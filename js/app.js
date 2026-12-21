/* =====================================================================
   AppleLAB — application (navigation, aperçus 60 fps, liquid glass,
   pont After Effects)
   ===================================================================== */
(function () {
  'use strict';
  var AL = window.AL, M = AL.Math;
  var doc = document, html = doc.documentElement, body = doc.body;
  var NS = 'http://www.w3.org/2000/svg', XL = 'http://www.w3.org/1999/xlink';

  /* ---------------- utilitaires ---------------- */
  function $(s, r) { return (r || doc).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  function el(tag, cls, htm) { var e = doc.createElement(tag); if (cls) e.className = cls; if (htm != null) e.innerHTML = htm; return e; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function icon(id) { return '<svg><use href="#' + id + '"/></svg>'; }
  function load(k, d) { try { var v = localStorage.getItem('applelab.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem('applelab.' + k, JSON.stringify(v)); } catch (e) { } }
  function copy(o) { return JSON.parse(JSON.stringify(o)); }
  function hexRgb(h) { h = String(h).replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); return [parseInt(h.substr(0, 2), 16) / 255, parseInt(h.substr(2, 2), 16) / 255, parseInt(h.substr(4, 2), 16) / 255]; }
  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return list[0]; }
  function num(x, d) { return +(+x).toFixed(d == null ? 3 : d); }
  function plural(n, w) { return n + ' ' + w + (n > 1 ? 's' : ''); }

  /* ---------------- état ---------------- */
  var SECTIONS = [
    { id: 'ease', name: 'Easing', icon: 'i-ease', sub: 'Courbes & ressorts' },
    { id: 'text', name: 'Texte', icon: 'i-text', sub: 'Animations de texte' },
    { id: 'trans', name: 'Transitions', icon: 'i-trans', sub: 'Entrées & sorties' },
    { id: 'glass', name: 'Liquid Glass', icon: 'i-glass', sub: 'Verre liquide natif' },
    { id: 'style', name: 'Styles', icon: 'i-style', sub: 'Looks de calque' },
    { id: 'shake', name: 'Shakes', icon: 'i-shake', sub: 'Tremblements' },
    { id: 'expr', name: 'Expressions', icon: 'i-expr', sub: 'Bibliothèque' },
    { id: 'settings', name: 'Réglages', icon: 'i-gear', sub: 'Préférences' }
  ];
  function idx(id) { for (var i = 0; i < SECTIONS.length; i++) if (SECTIONS[i].id === id) return i; return 0; }

  var S = {
    sec: load('sec', 'ease'),
    theme: load('theme', 'aurora'),
    settings: Object.assign({}, AL.SETTINGS_DEFAULT, load('settings', {})),
    fav: load('fav', {}),
    playing: true,
    ease: Object.assign({ id: 'hero', b: [0.16, 1, 0.3, 1], spring: null, mode: 'both' }, load('ease', {})),
    text: Object.assign({ id: 'fade-up', mode: 'in', at: 'layer', seq: 0, speed: 1, sample: 'Think different.' }, load('text', {})),
    trans: Object.assign({ id: 'apple-rise', dir: 'up', mode: 'in', dur: 0.6, at: 'layer', seq: 0 }, load('trans', {})),
    glass: Object.assign(copy(AL.GLASS[0]), { wrap: false }, load('glass', {})),
    style: Object.assign({ id: 'glow', k: 0.5, a: '#4fd6ff', b: '#a44bff' }, load('style', {})),
    shake: Object.assign(copy(AL.SHAKES[0]), { target: 'layer', mblur: true }, load('shake', {})),
    expr: Object.assign({ id: 'spring', vals: {} }, load('expr', {})),
    filter: {}, info: null
  };
  if (idx(S.sec) === 0 && S.sec !== 'ease') S.sec = 'ease';
  function persist(k) { save(k, S[k]); }

  /* ---------------- pont After Effects ---------------- */
  var cep = window.__adobe_cep__, CONNECTED = !!(cep && cep.evalScript);
  function jsArg(o) { return JSON.stringify(o).replace(/[\u007f-\uffff]/g, function (c) { return '\\u' + ('0000' + c.charCodeAt(0).toString(16)).slice(-4); }); }
  function call(fn, arg) {
    return new Promise(function (res) {
      if (!CONNECTED) return res({ ok: false, demo: true });
      try {
 cep.evalScript('ALAB.' + fn + '(' + (arg === undefined ? '' : jsArg(arg)) + ')', function (r) {
   try { res(JSON.parse(r)); } catch (e) { res({ ok: false, error: (r && r !== 'EvalScript error.') ? String(r) : 'Le moteur AppleLAB ne répond pas (host.jsx).' }); }
 });
      } catch (e) { res({ ok: false, error: e.message }); }
    });
  }

  /* ---------------- couleurs du thème (canvas) ---------------- */
  var C = {};
  function readColors() {
    var cs = getComputedStyle(html);
    ['accent', 'accent2', 'ink', 'ink2', 'ink3'].forEach(function (k) { C[k] = cs.getPropertyValue('--' + k).trim() || '#fff'; });
  }

  /* =====================================================================
     Boucle 60 fps
     ===================================================================== */
  var loops = [], clock = { t: 0, st: 0, last: 0 }, glowTick = null;
  var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.target.__loop) e.target.__loop.vis = e.isIntersecting; });
  }, { rootMargin: '40px' }) : null;
  function addLoop(fn, node, o) {
    var l = { fn: fn, el: node, vis: true, stage: !!(o && o.stage), thumb: !!(o && o.thumb), h: false, drawn: false };
    loops.push(l);
    if (node && io) { node.__loop = l; io.observe(node); }
    if (l.thumb && node) {
      var host = node.closest('.card') || node;
      host.addEventListener('pointerenter', function () { l.h = true; });
      host.addEventListener('pointerleave', function () { l.h = false; l.drawn = false; });
    }
    return l;
  }
  function clearLoops() { loops.length = 0; if (io) io.disconnect(); }

  function frame(now) {
    var dt = clock.last ? Math.min(0.05, (now - clock.last) / 1000) : 0.016;
    clock.last = now; clock.t += dt; if (S.playing) clock.st += dt;
    var live = S.settings.autoplay && S.settings.motion !== 'reduced';
    for (var i = 0; i < loops.length; i++) {
      var l = loops[i];
      if (!l.vis) continue;
      try {
        if (l.thumb) {
   if (!(live || l.h)) { if (!l.drawn) { l.fn(-1, dt); l.drawn = true; } continue; }
          l.drawn = false; l.fn(clock.t, dt);
 } else l.fn(l.stage ? clock.st : clock.t, dt);
      } catch (e) { if (window.console) console.error(e); }
    }
    updateReflections(dt);
    if (glowTick) glowTick(clock.t, dt);
    requestAnimationFrame(frame);
  }

  /* =====================================================================
     Liquid glass : reflets (curseur + navigation) & réfraction réelle
     ===================================================================== */
  var ptr = { x: innerWidth * 0.3, y: -60, moved: true }, nav = { ang: 0, target: 0 }, glassEls = [];
  function refreshGlass() { glassEls = $$('.glass, .glass-pill, [data-reflect]'); ptr.moved = true; }
  function updateReflections(dt) {
    var moving = Math.abs(nav.target - nav.ang) > 0.2;
    if (moving) nav.ang += (nav.target - nav.ang) * (1 - Math.exp(-dt * 4.5));
    if (!ptr.moved && !moving) return;
    ptr.moved = false;
    var refl = S.settings.reflections, H = innerHeight;
    for (var i = 0; i < glassEls.length; i++) {
      var g = glassEls[i], r = g.getBoundingClientRect();
      if (r.bottom < 0 || r.top > H || !r.width) continue;
      var mx = refl ? (ptr.x - r.left) / r.width * 100 : 30, my = refl ? (ptr.y - r.top) / r.height * 100 : -10;
      var ang = (refl ? Math.atan2(ptr.y - (r.top + r.height / 2), ptr.x - (r.left + r.width / 2)) * 57.2958 + 90 : 210) + nav.ang;
      g.style.setProperty('--mx', M.clamp(mx, -60, 160).toFixed(1) + '%');
      g.style.setProperty('--my', M.clamp(my, -80, 180).toFixed(1) + '%');
      g.style.setProperty('--ang', ang.toFixed(1) + 'deg');
    }
  }

  /* carte de déplacement « lentille » : bords bombés qui réfractent le fond */
  var lensCache = {}, lensCount = 0;
  function lensMap(w, h, r, bevel) {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
    var key = [w, h, Math.round(r), Math.round(bevel)].join('x');
    if (lensCache[key]) return lensCache[key];
    if (++lensCount > 60) { lensCache = {}; lensCount = 0; }
    var cv = doc.createElement('canvas'); cv.width = w; cv.height = h;
    var ctx = cv.getContext('2d'), im = ctx.createImageData(w, h), D = im.data, hw = w / 2, hh = h / 2;
    r = Math.max(0.5, Math.min(r, hw, hh)); bevel = Math.max(1, bevel);
    for (var j = 0; j < h; j++) {
      for (var i = 0; i < w; i++) {
        var px = i + 0.5 - hw, py = j + 0.5 - hh, sx = px < 0 ? -1 : 1, sy = py < 0 ? -1 : 1;
        var qx = Math.abs(px) - (hw - r), qy = Math.abs(py) - (hh - r), nx, ny, sd;
        if (qx > 0 && qy > 0) { var L = Math.sqrt(qx * qx + qy * qy) || 1; sd = L - r; nx = qx / L * sx; ny = qy / L * sy; }
        else if (qx > qy) { sd = qx - r; nx = sx; ny = 0; }
        else { sd = qy - r; nx = 0; ny = sy; }
 var dist = -sd, s = dist < bevel ? Math.pow(1 - Math.max(dist, 0) / bevel, 2) : 0, o = (j * w + i) * 4;
        D[o] = 128 - nx * s * 127; D[o + 1] = 128 - ny * s * 127; D[o + 2] = 128; D[o + 3] = 255;
      }
    }
    ctx.putImageData(im, 0, 0);
    return (lensCache[key] = cv.toDataURL());
  }
  function lensFilter(id, w, h, r, bevel, scale) {
    var f = doc.getElementById(id);
    if (!f) {
      f = doc.createElementNS(NS, 'filter'); f.id = id;
      f.setAttribute('filterUnits', 'userSpaceOnUse'); f.setAttribute('color-interpolation-filters', 'sRGB');
      var im = doc.createElementNS(NS, 'feImage'); im.setAttribute('result', 'map'); im.setAttribute('preserveAspectRatio', 'none');
      var dm = doc.createElementNS(NS, 'feDisplacementMap'); dm.setAttribute('in', 'SourceGraphic'); dm.setAttribute('in2', 'map');
      dm.setAttribute('xChannelSelector', 'R'); dm.setAttribute('yChannelSelector', 'G');
      f.appendChild(im); f.appendChild(dm); $('svg.defs defs').appendChild(f);
    }
    var url = lensMap(w, h, r, bevel), img = f.firstChild;
    ['x', 'y'].forEach(function (k) { f.setAttribute(k, 0); img.setAttribute(k, 0); });
    f.setAttribute('width', Math.round(w)); f.setAttribute('height', Math.round(h));
    img.setAttribute('width', Math.round(w)); img.setAttribute('height', Math.round(h));
    if (img.getAttribute('href') !== url) { img.setAttribute('href', url); img.setAttributeNS(XL, 'xlink:href', url); }
    f.lastChild.setAttribute('scale', scale);
  }
  function setBackdrop(e, v) { e.style.backdropFilter = v; e.style.webkitBackdropFilter = v; }
  function applyChrome() {
    [['#dock', 'lg-dock'], ['#actionbar', 'lg-bar']].forEach(function (p) {
      var e = $(p[0]), w = e.offsetWidth, h = e.offsetHeight;
      if (S.settings.refraction && w) {
 lensFilter(p[1], w, h, h / 2, Math.min(h * 0.42, 22), 30);
        setBackdrop(e, 'url(#' + p[1] + ') blur(var(--glass-blur)) saturate(var(--glass-sat)) brightness(1.05)');
      } else setBackdrop(e, '');
    });
  }

  /* =====================================================================
     Composants
     ===================================================================== */
  var mountQ = [], resizeQ = [];
  function onMount(f) { mountQ.push(f); }

  /* blob liquide : s'étire vers la cible puis se rétracte (x et y pour les filtres sur plusieurs lignes) */
  function moveBlob(blob, l, w, instant, top, h) {
    var y = top == null ? 0 : top, st = blob.__s;
    function put(x, ww, yy) {
      blob.style.transform = top == null ? 'translateX(' + x + 'px)' : 'translate(' + x + 'px,' + yy + 'px)';
      blob.style.width = ww + 'px'; if (h != null) blob.style.height = h + 'px';
    }
    if (!st || instant) {
      blob.style.transition = 'none'; put(l, w, y);
      blob.offsetWidth; blob.style.transition = ''; blob.__s = { l: l, w: w, y: y }; return;
    }
    if (st.l === l && st.w === w && st.y === y) return;
    var L = Math.min(st.l, l), R = Math.max(st.l + st.w, l + w);
    blob.classList.add('stretch'); put(L, R - L, y);
    clearTimeout(blob.__t);
    blob.__t = setTimeout(function () { blob.classList.remove('stretch'); put(l, w, y); }, 140);
    blob.__s = { l: l, w: w, y: y };
  }

  function seg(opts, value, onChange, cls) {
    var w = el('div', 'seg glass-pill ' + (cls || '')), blob = el('span', 'seg-blob');
    w.appendChild(blob);
    opts.forEach(function (o) {
      var b = el('button', o[0] === value ? 'on' : '', o[1]); b.dataset.v = o[0];
      b.setAttribute('aria-pressed', o[0] === value ? 'true' : 'false');
      if (o[2]) { b.dataset.tip = o[2]; if (!b.textContent.trim()) b.setAttribute('aria-label', o[2]); }
      b.onclick = function () {
        if (b.classList.contains('on')) return;
        $$('button', w).forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        place(); onChange(o[0]);
      };
      w.appendChild(b);
    });
    function place(instant) { var b = $('button.on', w); if (b) moveBlob(blob, b.offsetLeft, b.offsetWidth, instant, b.offsetTop, b.offsetHeight); else blob.style.width = '0'; }
    w.__place = place;
    w.set = function (v) {
      $$('button', w).forEach(function (x) { var on = x.dataset.v === String(v); x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      place();
    };
    onMount(function () { place(true); });
    return w;
  }

  /* ---------------------------------------------------------------
     Glisser fiable dans After Effects (CEP) : mousedown sur l'élément,
     puis mousemove / mouseup suivis sur la fenêtre, bouton testé à
     chaque mouvement (même méthode qu'AppleCRT). Un seul jeu
     d'écouteurs global : aucune fuite quand on change de section.
     --------------------------------------------------------------- */
  var activeDrag = null;
  function dragger(node, h) {
    node.addEventListener('mousedown', function (e) {
      if (e.button !== 0) return;
      if (h.down && h.down(e) === false) return;
      e.preventDefault(); activeDrag = h; body.classList.add('dragging');
    });
  }
  function endDrag(e) { var h = activeDrag; activeDrag = null; body.classList.remove('dragging'); if (h && h.up) h.up(e); }
  window.addEventListener('mousemove', function (e) {
    if (!activeDrag) return;
    if (e.buttons === 0) { endDrag(e); return; }   // bouton relâché hors du panneau
    activeDrag.move(e);
  });
  window.addEventListener('mouseup', function (e) { if (activeDrag) endDrag(e); });
  window.addEventListener('blur', function (e) { if (activeDrag) endDrag(e); });

  /* Curseur : un vrai <input type="range"> invisible posé sur toute la
     piste. C'est le moteur du panneau qui gère le glisser (méthode qui
     marche dans AE, comme AppleCRT) ; le visuel en verre reste dessous. */
  function slider(o) {
    var e = el('div', 'slider', '<div class="fill"></div><span class="lb">' + esc(o.label) + '</span><span class="val"></span>');
    var v = o.value, def = o.value, dec = o.step < 1 ? (String(o.step).split('.')[1] || '').length : 0, valEl = $('.val', e);
    var nat = el('input', 'native');
    nat.type = 'range'; nat.min = o.min; nat.max = o.max; nat.step = o.step; nat.value = v;
    nat.setAttribute('aria-label', o.label);
    e.appendChild(nat);
    function fmt(x) { return o.fmt ? o.fmt(x) : (+x).toFixed(dec) + (o.unit || ''); }
    function render() {
      e.style.setProperty('--v', M.clamp((v - o.min) / (o.max - o.min), 0, 1).toFixed(4)); valEl.textContent = fmt(v);
      if (+nat.value !== v) nat.value = v;
    }
    function set(x, emit) {
      x = M.clamp(Math.round(x / o.step) * o.step, o.min, o.max); x = +x.toFixed(6);
      if (x === v) return; v = x; render(); if (emit && o.onInput) o.onInput(v);
    }
    function end() { e.classList.remove('drag'); if (o.onEnd) o.onEnd(v); }
    nat.addEventListener('input', function () { e.classList.add('drag'); set(+nat.value, true); });
    nat.addEventListener('change', end);
    nat.addEventListener('mousedown', function () { e.classList.add('drag'); });
    nat.addEventListener('mouseup', function () { e.classList.remove('drag'); });
    /* double-clic : sur la valeur = saisie, ailleurs = valeur par défaut */
    nat.addEventListener('dblclick', function (ev) {
      var r = valEl.getBoundingClientRect();
      if (ev.clientX >= r.left - 8) edit();
      else { set(def, true); end(); }
    });
    nat.addEventListener('wheel', function (ev) { if (!ev.altKey) return; ev.preventDefault(); set(v + (ev.deltaY < 0 ? 1 : -1) * o.step, true); end(); }, { passive: false });
    nat.addEventListener('keydown', function (k) { k.stopPropagation(); });
    function edit() {
      if ($('input.edit', e)) return;
      var i = el('input', 'edit'), pct = o.fmt === FMT.pct, gone = false;
      i.value = pct ? Math.round(v * 100) : (+v).toFixed(dec); e.appendChild(i); i.focus(); i.select();
      function fin(ok) { if (gone) return; gone = true; if (ok) { var x = parseFloat(String(i.value).replace(',', '.')); if (!isNaN(x)) { set(pct ? x / 100 : x, true); end(); } } i.remove(); }
      i.onkeydown = function (k) { if (k.key === 'Enter') fin(true); if (k.key === 'Escape') fin(false); k.stopPropagation(); };
      i.onblur = function () { fin(true); };
    }
    render();
    return { el: e, set: function (x) { v = x; render(); }, get: function () { return v; } };
  }

  var FMT = { pct: function (x) { return Math.round(x * 100) + ' %'; }, sec: function (x) { return (+x).toFixed(2) + ' s'; }, fr: function (x) { return Math.round(x) + ' im.'; }, mul: function (x) { return (+x).toFixed(2) + '×'; } };

  function sw(on, cb) {
    var b = el('button', 'switch' + (on ? ' on' : '')); b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', on ? 'true' : 'false');
    b.onclick = function () { on = !on; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); cb(on); };
    return b;
  }
  function row(label, ctrl, tip) {
    var r = el('div', 'row', '<span>' + esc(label) + '</span>'); if (tip) r.dataset.tip = tip; r.appendChild(ctrl);
    if (ctrl.classList && ctrl.classList.contains('switch') && !ctrl.getAttribute('aria-label')) ctrl.setAttribute('aria-label', label);
    return r;
  }
  function colorInput(v, cb, label) {
    var w = el('label', 'color'); w.style.background = v;
    var i = el('input'); i.type = 'color'; i.value = v; i.setAttribute('aria-label', label || 'Couleur');
    i.oninput = function () { w.style.background = i.value; cb(i.value); };
    w.appendChild(i); return w;
  }
  function btn(label, ic, fn, cls) { var b = el('button', 'btn glass-pill ' + (cls || ''), (ic ? icon(ic) : '') + '<span>' + label + '</span>'); b.onclick = fn; return b; }
  function head(title, desc) { return el('div', 'head reveal', '<div><h2>' + title + '</h2><p>' + desc + '</p></div>'); }
  function panel(title, pill) { var p = el('div', 'glass panel reveal'); if (title) p.innerHTML = '<h3>' + title + (pill ? '<span class="pill">' + pill + '</span>' : '') + '</h3>'; return p; }
  function label(t) { return el('div', 'label reveal', t); }
  var playBtns = [];
  function stage(h) {
    var st = el('div', 'glass stage reveal'), sc = el('div', 'screen');
    if (h) sc.style.height = h + 'px';
    st.appendChild(sc); return { st: st, sc: sc };
  }
  function hudPlay(sc) {
    var hud = el('div', 'hud hud-tr');
    var pb = el('button', 'icon-btn glass-pill', icon(S.playing ? 'i-pause' : 'i-play')); pb.dataset.tip = 'Lecture / pause · Espace'; pb.setAttribute('aria-label', S.playing ? 'Mettre l’aperçu en pause' : 'Lire l’aperçu'); pb.onclick = togglePlay;
    var rb = el('button', 'icon-btn glass-pill', icon('i-replay')); rb.dataset.tip = 'Rejouer'; rb.setAttribute('aria-label', 'Rejouer l’aperçu'); rb.onclick = function () { clock.st = 0; if (!S.playing) togglePlay(); };
    hud.appendChild(pb); hud.appendChild(rb); sc.appendChild(hud); playBtns.push(pb);
  }
  function chip(sc, pos, txt) { var h = el('div', 'hud hud-' + pos), c = el('span', 'chip-s', esc(txt)); h.appendChild(c); sc.appendChild(h); return c; }
  function scrub(sc) { var s = el('div', 'scrub', '<i></i>'); sc.appendChild(s); return s; }
  function togglePlay() {
    S.playing = !S.playing;
    playBtns.forEach(function (b) {
      b.innerHTML = icon(S.playing ? 'i-pause' : 'i-play');
      b.setAttribute('aria-label', S.playing ? 'Mettre l’aperçu en pause' : 'Lire l’aperçu');
    });
  }

  function fitCanvas(cv) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    var ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    return { ctx: ctx, w: w, h: h };
  }

  /* favoris */
  function isFav(sec, id) { return !!(S.fav[sec] && S.fav[sec].indexOf(id) >= 0); }
  function toggleFav(sec, id, b) {
    var l = S.fav[sec] = S.fav[sec] || [], i = l.indexOf(id);
    if (i >= 0) l.splice(i, 1); else l.push(id);
    b.classList.toggle('on', i < 0); save('fav', S.fav);
  }

  /* carte de preset */
  function card(sec, item, thumb, onPick) {
    var c = el('div', 'card glass reveal');
    c.tabIndex = 0; c.dataset.id = item.id;
    c.innerHTML = '<div class="thumb"></div><div class="meta"><span class="nm">' + esc(item.name) + '</span><span class="tg">' + esc(item.tag || '') + '</span></div>' +
      '<button class="quick" data-tip="Appliquer directement" aria-label="Appliquer directement le preset">' + icon('i-bolt') + '</button>' +
      '<button class="fav' + (isFav(sec, item.id) ? ' on' : '') + '" data-tip="Favori" aria-label="Favori" aria-pressed="' + (isFav(sec, item.id) ? 'true' : 'false') + '">' + icon('i-star') + '</button>';
    thumb($('.thumb', c), item);
    c.addEventListener('click', function (e) {
      var fb = e.target.closest('.fav');
      if (fb) { toggleFav(sec, item.id, fb); fb.setAttribute('aria-pressed', fb.classList.contains('on') ? 'true' : 'false'); return; }
      onPick(item);
      if (e.target.closest('.quick')) applyNow();
    });
    c.addEventListener('keydown', function (e) {
      if (e.target !== c) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(item); }
    });
    c.addEventListener('pointermove', function (e) {
      var r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      c.style.setProperty('--ry', (x * 12).toFixed(2) + 'deg'); c.style.setProperty('--rx', (-y * 12).toFixed(2) + 'deg');
    });
    c.addEventListener('pointerleave', function () { c.style.setProperty('--ry', '0deg'); c.style.setProperty('--rx', '0deg'); });
    return c;
  }
  function markOn(grid, id) { $$('.card', grid).forEach(function (c) { c.classList.toggle('on', c.dataset.id === id); }); }

  /* galerie : recherche + filtres + grille */
  function gallery(sec, list, thumb, onPick, current) {
    var wrap = el('div', 'gal');
    var tags = ['Tous', '★'];
    list.forEach(function (it) { if (it.tag && tags.indexOf(it.tag) < 0) tags.push(it.tag); });
    var search = el('label', 'search glass-pill reveal', icon('i-search') + '<input placeholder="Rechercher un preset…  ( / )" aria-label="Rechercher un preset">');
    var input = $('input', search);
    /* filtres sur plusieurs lignes : tous les tags restent visibles sans défilement horizontal caché */
    var sg = seg(tags.map(function (t) { return [t, t === '★' ? icon('i-star') : esc(t), t === '★' ? 'Favoris' : '']; }), S.filter[sec] || 'Tous', function (v) { S.filter[sec] = v; apply(true); }, 'sm reveal wrap');
    var grid = el('div', 'grid');
    var cards = list.map(function (it) { var c = card(sec, it, thumb, function (x) { onPick(x); markOn(grid, x.id); }); grid.appendChild(c); return c; });
    var empty = el('div', 'about');
    function apply(anim) {
      var q = (input.value || '').toLowerCase().trim(), f = S.filter[sec] || 'Tous', n = 0;
      cards.forEach(function (c, i) {
        var it = list[i];
        var ok = (f === 'Tous' || (f === '★' ? isFav(sec, it.id) : it.tag === f)) && (!q || (it.name + ' ' + it.tag).toLowerCase().indexOf(q) >= 0);
        c.style.display = ok ? '' : 'none';
        if (ok && anim) { c.style.animation = 'none'; c.offsetWidth; c.style.animation = ''; c.style.setProperty('--i', n); }
        if (ok) n++;
      });
      empty.textContent = n ? '' : (f === '★' ? 'Aucun favori pour l’instant : survole un preset et touche l’étoile.' : 'Aucun preset ne correspond.');
      empty.style.display = n ? 'none' : '';
    }
    input.oninput = function () { apply(true); };
    wrap.appendChild(search); wrap.appendChild(sg); wrap.appendChild(grid); wrap.appendChild(empty);
    apply(false); markOn(grid, current);
    return { el: wrap, grid: grid };
  }

  /* =====================================================================
     Barre d'action
     ===================================================================== */
  var action = { run: null, sub: null };
  function setAction(title, subFn, lbl, run) {
    $('#abTitle').textContent = title; action.sub = subFn; action.run = run;
    $('#applyLabel').textContent = lbl || 'Appliquer';
    $('#actionbar').classList.toggle('hide', !run);
    updateSub();
  }
  function updateSub() { $('#abSub').textContent = action.sub ? action.sub() : ''; }
  function sel(kind) {
    if (!CONNECTED) return 'Aperçu · mode démo';
    var i = S.info;
    if (!i || !i.comp) return 'Ouvre une composition';
    var n = i.layers.length;
    if (kind === 'keys') return i.keys ? plural(i.keys, 'clé') + ' sélectionnée' + (i.keys > 1 ? 's' : '') : (n ? plural(n, 'calque') + ' · toutes les clés' : 'Sélectionne des images clés');
    if (kind === 'text') { var t = i.layers.filter(function (l) { return l.type === 'text'; }).length; return t ? plural(t, 'calque') + ' texte' : 'Sélectionne un calque texte'; }
    if (kind === 'comp') return i.comp.name + ' · ' + i.comp.w + '×' + i.comp.h;
    return n ? plural(n, 'calque') + ' sélectionné' + (n > 1 ? 's' : '') : 'Sélectionne un calque';
  }
  function applyNow() {
    if (!action.run) return;
    var b = $('#applyBtn');
    if (b.classList.contains('busy')) return;
    b.classList.add('busy');
    /* une erreur synchrone de l'action ne doit pas laisser le bouton bloqué */
    Promise.resolve().then(function () { return action.run(); }).then(function (r) {
      b.classList.remove('busy');
      if (r && r.ok) { b.classList.add('done'); setTimeout(function () { b.classList.remove('done'); }, 1100); toast(r.msg || 'Appliqué', 'ok'); refreshInfo(); }
      else if (r && r.demo) toast('Aperçu uniquement : ouvre AppleLAB dans After Effects pour appliquer.', 'info');
      else toast((r && r.error) || 'Erreur inconnue', 'err');
    }).catch(function (e) {
      b.classList.remove('busy'); toast((e && e.message) || 'Erreur inconnue', 'err');
    });
  }

  /* =====================================================================
     Toasts & infobulles
     ===================================================================== */
  function toast(msg, type) {
    var w = $('#toasts'), t = el('div', 'toast glass-pill ' + (type || ''), '<span class="ic">' + icon(type === 'err' ? 'i-x' : type === 'info' ? 'i-bolt' : 'i-check') + '</span><span>' + esc(msg) + '</span>');
    w.appendChild(t);
    while (w.children.length > 3) w.removeChild(w.firstChild);
    setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 320); }, type === 'err' ? 3800 : 2300);
  }
  var tipT = null, tipEl;
  function initTips() {
    tipEl = $('#tip');
    doc.addEventListener('pointerover', function (e) {
      var t = e.target.closest && e.target.closest('[data-tip]');
      clearTimeout(tipT); tipEl.classList.remove('on');
      if (!t) return;
      tipT = setTimeout(function () {
        tipEl.textContent = t.dataset.tip;
        var r = t.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight;
        var x = M.clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8), y = r.top - h - 8;
        if (y < 6) y = r.bottom + 8;
 tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px'; tipEl.classList.add('on');
      }, 450);
    });
    doc.addEventListener('mousedown', function () { clearTimeout(tipT); tipEl.classList.remove('on'); });
  }

  /* =====================================================================
     Moteur d'aperçu : texte
     ===================================================================== */
  function buildText(box, str, unit) {
    box.innerHTML = '';
    var units = [];
    String(str || ' ').split('\n').forEach(function (ln) {
      var L = el('div', 'line'); box.appendChild(L);
      if (unit === 'lines') units.push(L);
      ln.split(' ').forEach(function (wd, wi) {
 if (wi > 0) L.appendChild(el('span', 'sp', '&nbsp;'));
 var W = el('span', 'w'); L.appendChild(W);
        if (unit === 'words') units.push(W);
 for (var i = 0; i < wd.length; i++) { var c = el('span', 'c'); c.textContent = wd[i]; W.appendChild(c); if (unit === 'chars') units.push(c); }
      });
    });
    return units;
  }
  function applyUnit(u, P, a, fs) {
    a = Math.round(a * 10000) / 10000;
    if (a === u.__a) return; u.__a = a;
    if (a === 0) { u.style.transform = ''; u.style.opacity = ''; u.style.filter = ''; u.style.marginRight = ''; return; }
    var t = '';
    if (P.pos) t += 'translate3d(' + (P.pos[0] * a).toFixed(4) + 'em,' + (P.pos[1] * a).toFixed(4) + 'em,0)';
    if (P.rotX) t += ' rotateX(' + (P.rotX * a).toFixed(2) + 'deg)';
    if (P.rot) t += ' rotate(' + (P.rot * a).toFixed(2) + 'deg)';
    if (P.skew) t += ' skewX(' + (P.skew * a).toFixed(2) + 'deg)';
    if (P.scale != null) t += ' scale(' + (M.lerp(100, P.scale, a) / 100).toFixed(4) + ')';
    u.style.transform = t;
    u.style.opacity = P.opacity != null ? M.clamp(M.lerp(1, P.opacity / 100, a), 0, 1).toFixed(3) : '';
    u.style.filter = P.blur ? 'blur(' + Math.max(0, P.blur * fs * a * 0.5).toFixed(2) + 'px)' : '';
    u.style.marginRight = P.tracking ? (P.tracking / 1000 * a).toFixed(4) + 'em' : '';
  }
  function orderK(o, i, n) { return o === 'center' ? Math.abs(i - (n - 1) / 2) : o === 'random' ? Math.floor(M.hash(i + 1) * n) : i; }
  function textTL(p, n, mode, speed) {
    var d = Math.max(p.dur / speed, 0.001), s = p.stagger / speed, mk = p.order === 'center' ? (n - 1) / 2 : (n - 1);
    var span = d + s * Math.max(mk, 0), hold = 1.0, gap = 0.45, E = M.fn(p.ease), ks = [];
    for (var i = 0; i < n; i++) ks.push(orderK(p.order, i, n));
    var cyc = mode === 'both' ? span * 2 + hold + gap : span + hold + gap;
    function u(i, x) { return M.clamp((x - ks[i] * s) / d, 0, 1); }
    return {
      cyc: cyc, span: span,
      at: function (i, t) {
        if (t < 0) return 0;
 var tt = t % cyc;
        if (mode === 'in') return tt <= span + hold ? 1 - E(u(i, tt)) : 1;
        if (mode === 'out') return tt < hold ? 0 : (tt < hold + span ? E(u(i, tt - hold)) : 1);
        if (tt < span + hold) return 1 - E(u(i, tt));
        return tt < span * 2 + hold ? E(u(i, tt - span - hold)) : 1;
      }
    };
  }

  /* code d'easing pour les expressions AE (mêmes formules que M.fn) */
  function easeCode(e) {
    function r(x) { return String(+(+x).toFixed(6)); }
    switch (e.t) {
      case 'bez':
        var b = e.b, cx = 3 * b[0], bx = 3 * (b[2] - b[0]) - cx, ax = 1 - cx - bx, cy = 3 * b[1], by = 3 * (b[3] - b[1]) - cy, ay = 1 - cy - by;
        return 'function E(p){if(p<=0)return 0;if(p>=1)return 1;var lo=0,hi=1,t=p;for(var i=0;i<22;i++){var x=((' + r(ax) + '*t+' + r(bx) + ')*t+' + r(cx) + ')*t;if(x<p)lo=t;else hi=t;t=(lo+hi)/2;}return((' + r(ay) + '*t+' + r(by) + ')*t+' + r(cy) + ')*t;}';
      case 'back': return 'function E(p){var c=' + r(e.k || 1.70158) + ',d=c+1;return 1+d*Math.pow(p-1,3)+c*Math.pow(p-1,2);}';
      case 'elastic': return 'function E(p){return p<=0?0:p>=1?1:Math.pow(2,-10*p)*Math.sin((p*10-0.75)*2*Math.PI/3)+1;}';
      case 'bounce': return 'function E(x){var n=7.5625,d=2.75;if(x<1/d)return n*x*x;if(x<2/d){x-=1.5/d;return n*x*x+0.75;}if(x<2.5/d){x-=2.25/d;return n*x*x+0.9375;}x-=2.625/d;return n*x*x+0.984375;}';
      case 'step': return 'function E(p){return p>0?1:0;}';
      case 'spring':
        /* mêmes formules que M.spring : critique (z >= 1) = exponentielle simple */
        var z = 1 - M.clamp(e.bounce, 0, 0.95) * 0.85, w = z < 1 ? 6.2 / z : 9, wd = w * Math.sqrt(Math.max(1 - z * z, 1e-4));
        if (z < 1) return 'function E(u){if(u<=0)return 0;if(u>=1)return 1;var e=Math.exp(-' + r(z * w) + '*u);return 1-e*(Math.cos(' + r(wd) + '*u)+' + r(z * w / wd) + '*Math.sin(' + r(wd) + '*u));}';
        return 'function E(u){if(u<=0)return 0;if(u>=1)return 1;var e=Math.exp(-' + r(z * w) + '*u);return 1-e*(1+' + r(w) + '*u);}';
    }
    return 'function E(p){return p;}';
  }
  function textExpr(p, out, at, speed) {
    var d = num(Math.max(p.dur / speed, 0.001), 4), s = num(p.stagger / speed, 4);
    var ord = p.order === 'center' ? 'Math.abs(i-(n-1)/2)' : p.order === 'random' ? '(seedRandom(textIndex,true),Math.floor(random(n)))' : 'i';
    var mk = p.order === 'center' ? '(n-1)/2' : '(n-1)';
    var st = (out && at === 'layer') ? '__T0__-(' + d + '+' + s + '*' + mk + ')' : '__T0__';
    return '// AppleLAB · ' + p.name + (out ? ' (sortie)' : '') + '\n' + easeCode(p.ease) +
      '\nvar d=' + d + ',s=' + s + ',n=textTotal,i=textIndex-1,k=' + ord + ',st=' + st + ';' +
      '\nvar u=Math.min(Math.max((time-st-k*s)/d,0),1),a=100*' + (out ? 'E(u)' : '(1-E(u))') + ';\n[a,a,a];';
  }

  /* =====================================================================
     Moteur d'aperçu : transitions
     ===================================================================== */
  var DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  var GDIR = { up: 'to top', down: 'to bottom', left: 'to left', right: 'to right' }, GOPP = { up: 'to bottom', down: 'to top', left: 'to right', right: 'to left' };
  function mirrorB(b) { return [1 - b[2], 1 - b[3], 1 - b[0], 1 - b[1]]; }
  function transPose(e, tr, amt, H, dir, isIn) {
    var d = DIRV[dir] || DIRV.up, sg = isIn ? -1 : 1, rs = isIn ? 1 : -1, t = '';
    var x = tr.pos ? d[0] * tr.pos * H * sg * amt : 0, y = tr.pos ? d[1] * tr.pos * H * sg * amt : 0;
    if (tr.rotY) t += 'perspective(520px) ';
    t += 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)';
    if (tr.rotY) t += ' rotateY(' + (tr.rotY * amt * rs).toFixed(2) + 'deg)';
    if (tr.rot) t += ' rotate(' + (tr.rot * amt * rs).toFixed(2) + 'deg)';
    if (tr.scale != null) t += ' scale(' + M.lerp(1, tr.scale / 100, amt).toFixed(4) + ')';
    e.style.transform = t;
    e.style.opacity = tr.opacity != null ? M.clamp(M.lerp(1, tr.opacity / 100, amt), 0, 1).toFixed(3) : '';
    e.style.filter = tr.blur ? 'blur(' + (tr.blur * H * amt).toFixed(2) + 'px)' : '';
    if (tr.wipe != null) {
      var f = tr.wipe * 100, p = (1 - amt) * (100 + f), g = (isIn ? GDIR : GOPP)[dir] || 'to top';
      var m = amt <= 0 ? 'none' : 'linear-gradient(' + g + ', #000 ' + (p - f).toFixed(2) + '%, transparent ' + (p + 0.01).toFixed(2) + '%)';
      e.style.webkitMaskImage = m; e.style.maskImage = m;
    }
  }
  function transTL(P, dur, mode) {
    var hold = 0.9, gap = 0.5, Ein = M.bezier.apply(null, P.b), Eout = M.bezier.apply(null, mirrorB(P.b));
    var cyc = mode === 'both' ? dur * 2 + hold + gap : dur + hold + gap;
    return {
      cyc: cyc,
      at: function (t) {
 if (t < 0) return { a: 0, i: true };
        var tt = t % cyc;
        if (mode === 'in') return tt < dur ? { a: 1 - Ein(tt / dur), i: true } : (tt < dur + hold ? { a: 0, i: true } : { a: 1, i: true });
        if (mode === 'out') return tt < hold ? { a: 0, i: false } : (tt < hold + dur ? { a: Eout((tt - hold) / dur), i: false } : { a: 1, i: false });
        if (tt < dur) return { a: 1 - Ein(tt / dur), i: true };
        if (tt < dur + hold) return { a: 0, i: true };
        if (tt < dur * 2 + hold) return { a: Eout((tt - dur - hold) / dur), i: false };
        return { a: 1, i: false };
      }
    };
  }

  /* =====================================================================
     Moteur d'aperçu : shakes
     ===================================================================== */
  function shakeAt(P, t) {
    var A = P.amp, F = Math.max(P.freq, 0.01), R = P.rot, k = P.decay > 0 ? Math.exp(-P.decay * (t % 2.2)) : 1, o = { x: 0, y: 0, r: 0, s: 1 }, TAU = Math.PI * 2, a, tq;
    switch (P.type) {
      case 'jitter': tq = Math.floor(t * Math.max(1, F)); o.x = (M.hash(tq * 13.1) * 2 - 1) * A * k; o.y = (M.hash(tq * 7.7 + 3) * 2 - 1) * A * k; o.r = (M.hash(tq * 3.3 + 9) * 2 - 1) * R * k; break;
      case 'vibrate': a = t * F * TAU; o.x = A * k * Math.sin(a); o.y = A * k * 0.6 * Math.sin(a * 1.37 + 1); break;
      case 'float': a = t * F * TAU; o.x = A * 0.5 * Math.sin(a); o.y = A * Math.sin(a * 0.83 + 1.3); o.r = R * Math.sin(a * 0.7); break;
      case 'glitch': tq = Math.floor(t * F); var g = M.hash(tq * 5.1 + 0.3) > 0.7; o.x = g ? (M.hash(tq * 2.3) * 2 - 1) * A * k : 0; o.y = g ? (M.hash(tq * 9.1) * 2 - 1) * A * 0.15 * k : 0; break;
      case 'pulse': var p = (t * F) % 1, b = Math.exp(-Math.pow((p - 0.1) / 0.04, 2)) + 0.6 * Math.exp(-Math.pow((p - 0.3) / 0.05, 2)); o.s = 1 + A / 100 * b * k; break;
      default: o.x = M.noise(t * F * 2.2, 1.3) * A * k; o.y = M.noise(t * F * 2.2, 7.9) * A * k; o.r = M.noise(t * F * 2.2, 4.4) * R * k;
    }
    return o;
  }

  /* =====================================================================
     Moteur d'aperçu : expressions
     ===================================================================== */
  function smooth(x) { x = M.clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function thousands(s) { return s.replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  var EXPV = {
    spring: function (t, v) { var cy = 1.8, ph = Math.floor(t / cy) % 2, tt = t % cy, f = ph ? 0.32 : -0.32, sp = M.spring(v.bounce); return { x: f - 2 * f * sp(Math.min(tt / 1.2, 1)) }; },
    overshoot: function (t, v) {
      var cy = 2.2, ph = Math.floor(t / cy) % 2, tt = t % cy, f = ph ? 0.3 : -0.3, to = -f, mv = 0.35;
      if (tt < mv) { var u = tt / mv; return { x: f + (to - f) * u * u }; }
      var t2 = tt - mv, vel = (to - f) / mv * 2; return { x: to + vel * v.amp * Math.sin(v.freq * t2 * 2 * Math.PI) / Math.exp(v.decay * t2) };
    },
    loop: function (t, v) {
      var E = M.bezier(0.65, 0, 0.35, 1), p = (t % 1.2) / 1.2, ph = Math.floor(t / 1.2) % 2;
      if (v.type === 'pingpong') return { x: -0.32 + 0.64 * E(ph ? 1 - p : p) };
      if (v.type === 'cycle') return { x: -0.32 + 0.64 * E(p) };
      return { x: ((t * 0.5) % 1.2) - 0.6 };
    },
    wiggle: function (t, v) { return { x: M.noise(t * v.freq * 2.2, 1) * v.amp / 260, y: M.noise(t * v.freq * 2.2, 5) * v.amp / 260 }; },
    autofade: function (t, v) { var L = 3, tt = t % (L + 0.6), d = v.dur / 30; return { o: tt > L ? 0 : Math.min(smooth(tt / d), smooth((L - tt) / d)) }; },
    counter: function (t, v) {
      var cy = v.dur + 1.4, u = Math.min((t % cy) / v.dur, 1); u = u >= 1 ? 1 : 1 - Math.pow(2, -10 * u);
      var s = (v.from + (v.to - v.from) * u).toFixed(v.dec).split('.'); s[0] = thousands(s[0]);
      return { txt: (v.prefix || '') + s.join(',') + (v.suffix || '') };
    },
    typewriter: function (t, v) {
      var s = 'Hello, AppleLAB.', cy = s.length / v.cps + 1.6 + v.delay, tt = t % cy, n = Math.max(0, Math.floor((tt - v.delay) * v.cps));
      return { txt: s.substr(0, n) + ((n < s.length || Math.floor(t * 2) % 2 === 0) ? '|' : '\u2009') };
    },
    pendulum: function (t, v) { var tt = t % 5; return { r: v.amp * Math.sin(tt * v.freq * 2 * Math.PI) * Math.exp(-v.decay * tt), origin: '50% -60%' }; },
    orbit: function (t, v) { var a = t * v.freq * 2 * Math.PI; return { x: Math.cos(a) * v.r / 600, y: Math.sin(a) * v.r * v.ratio / 600 }; },
    breathe: function (t, v) { return { s: 1 + v.amp / 100 * Math.sin(t * v.freq * 2 * Math.PI) }; },
    squash: function (t, v) { var x = 0.33 * Math.sin(t * 2.4), vel = Math.abs(0.33 * 2.4 * Math.cos(t * 2.4)) * 1080, k = Math.min(vel / v.max, 1) * v.amount / 100; return { x: x, sx: 1 + k, sy: 1 - k * 0.5 }; },
    autoorient: function (t, v) { var a = t * 1.3; return { x: 0.34 * Math.cos(a), y: 0.24 * Math.sin(a), r: Math.atan2(0.24 * Math.cos(a), -0.34 * Math.sin(a)) * 57.2958 + v.offset, arrow: true }; },
    blink: function (t, v) { var s = Math.sin(t * v.freq * 2 * Math.PI), k = v.soft; return { o: k > 0 ? M.clamp(0.5 + s / (2 * k), 0, 1) : (s > 0 ? 1 : 0) }; },
    'delay-follow': function (t, v) { function P(x) { return { x: 0.33 * Math.sin(x * 1.7), y: 0.22 * Math.sin(x * 2.6) }; } var a = P(t), b = P(t - v.delay / 30); return { x: a.x, y: a.y, f: b }; }
  };
  function exprVals(ex) {
    var v = {}, saved = S.expr.vals[ex.id] || {};
    ex.params.forEach(function (p) { v[p.k] = saved[p.k] != null ? saved[p.k] : p.v; });
    return v;
  }
  function poseBox(b, st, H) {
    var t = 'translate3d(' + ((st.x || 0) * H).toFixed(2) + 'px,' + ((st.y || 0) * H).toFixed(2) + 'px,0)';
    if (st.r) t += ' rotate(' + st.r.toFixed(2) + 'deg)';
    if (st.s != null) t += ' scale(' + st.s.toFixed(4) + ')';
    if (st.sx != null) t += ' scale(' + st.sx.toFixed(4) + ',' + st.sy.toFixed(4) + ')';
    b.style.transform = t; b.style.opacity = st.o != null ? st.o.toFixed(3) : '';
    b.style.transformOrigin = st.origin || '';
  }
  function highlight(code) {
    var re = /(\/\/[^\n]*)|("(?:[^"\\]|\\.)*")|(\b\d+(?:\.\d+)?\b)|(\b(?:var|function|if|else|return|for|while|true|false)\b)|(\b[A-Za-z_]\w*(?=\())/g, out = '', last = 0, m;
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index));
      out += '<span class="' + (m[1] ? 'c' : m[2] ? 's' : m[3] ? 'n' : m[4] ? 'k' : 'f') + '">' + esc(m[0]) + '</span>';
      last = re.lastIndex;
    }
    return out + esc(code.slice(last));
  }
  function copyText(t) {
    function fb() { var a = el('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; body.appendChild(a); a.select(); try { doc.execCommand('copy'); } catch (e) { } a.remove(); }
    try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).catch(fb); else fb(); } catch (e) { fb(); }
    toast('Copié dans le presse-papiers', 'ok');
  }

  /* =====================================================================
     SECTIONS
     ===================================================================== */
  var RENDER = {};

  /* ---------------- 1 · EASING ---------------- */
  function easeTarget() { return S.ease.spring != null ? M.spring(S.ease.spring) : M.bezier.apply(null, S.ease.b); }
  function drawCurveThumb(cv, fn, p) {
    var f = fitCanvas(cv), ctx = f.ctx, w = f.w, h = f.h, pad = 10, y0 = -0.35, y1 = 1.35;
    function X(x) { return pad + x * (w - pad * 2); } function Y(y) { return h - pad - (y - y0) / (y1 - y0) * (h - pad * 2); }
    ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(1), Y(1)); ctx.stroke(); ctx.setLineDash([]);
    var g = ctx.createLinearGradient(0, 0, w, 0); g.addColorStop(0, C.accent); g.addColorStop(1, C.accent2);
    ctx.strokeStyle = g; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath();
    for (var i = 0; i <= 48; i++) { var x = i / 48, y = fn(x); if (i) ctx.lineTo(X(x), Y(y)); else ctx.moveTo(X(x), Y(y)); }
    ctx.stroke();
    if (p != null) {
      var yy = fn(p); ctx.fillStyle = '#fff'; ctx.shadowColor = C.accent; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(X(p), Y(yy), 3.5, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    }
  }

  RENDER.ease = function () {
    var s = el('div'), E = S.ease;
    s.appendChild(head('Easing', 'Dessine ta courbe ou choisis un preset, puis applique-la aux images clés sélectionnées.'));

    /* éditeur de courbe */
    var st = el('div', 'glass stage reveal'), cw = el('div', 'curve-wrap'), cv = el('canvas');
    cw.appendChild(cv); st.appendChild(cw); s.appendChild(st);
    var nameChip = el('span', 'chip-s'), hud = el('div', 'hud hud-tl'); hud.style.top = '16px'; hud.style.left = '16px'; hud.appendChild(nameChip); cw.appendChild(hud);

    var N = 80, cur = new Float32Array(N + 1), tgt = new Float32Array(N + 1), hc = E.b.slice(), rng = [-0.3, 1.3], drag = -1, hover = -1, layout = null;
    function setTarget(instant) {
      var fn = easeTarget(); for (var i = 0; i <= N; i++) { tgt[i] = fn(i / N); if (instant) cur[i] = tgt[i]; }
      if (instant) hc = E.b.slice();
    }
    setTarget(true);
    function sample(x) { var f = M.clamp(x, 0, 1) * N, i = Math.floor(f), r = f - i; return i >= N ? cur[N] : cur[i] + (cur[i + 1] - cur[i]) * r; }

    addLoop(function (t, dt) {
      var k = drag >= 0 ? 1 : 1 - Math.exp(-dt * 13), lo = -0.25, hi = 1.25, i;
      for (i = 0; i <= N; i++) { cur[i] += (tgt[i] - cur[i]) * k; lo = Math.min(lo, cur[i] - 0.08); hi = Math.max(hi, cur[i] + 0.08); }
      var bez = E.spring == null;
      for (i = 0; i < 4; i++) hc[i] += (E.b[i] - hc[i]) * k;
      if (bez) { lo = Math.min(lo, hc[1] - 0.1, hc[3] - 0.1); hi = Math.max(hi, hc[1] + 0.1, hc[3] + 0.1); }
      rng[0] += (lo - rng[0]) * (1 - Math.exp(-dt * 8)); rng[1] += (hi - rng[1]) * (1 - Math.exp(-dt * 8));
      var f = fitCanvas(cv), ctx = f.ctx, w = f.w, h = f.h, px = 26, py = 22;
      function X(x) { return px + x * (w - px * 2); } function Y(y) { return h - py - (y - rng[0]) / (rng[1] - rng[0]) * (h - py * 2); }
      layout = { X: X, Y: Y, w: w, h: h, px: px, py: py };
      /* grille */
      ctx.lineWidth = 1;
      for (i = 0; i <= 4; i++) { ctx.strokeStyle = 'rgba(255,255,255,' + (i % 4 === 0 ? 0.1 : 0.04) + ')'; ctx.beginPath(); ctx.moveTo(X(i / 4), Y(rng[0])); ctx.lineTo(X(i / 4), Y(rng[1])); ctx.stroke(); }
      [0, 1].forEach(function (y) { ctx.strokeStyle = 'rgba(255,255,255,.1)'; ctx.beginPath(); ctx.moveTo(X(0), Y(y)); ctx.lineTo(X(1), Y(y)); ctx.stroke(); });
      ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(1), Y(1)); ctx.stroke(); ctx.setLineDash([]);
      /* aire + courbe */
      var g = ctx.createLinearGradient(0, 0, w, 0); g.addColorStop(0, C.accent); g.addColorStop(1, C.accent2);
      var fill = ctx.createLinearGradient(0, Y(1), 0, Y(0)); fill.addColorStop(0, 'rgba(255,255,255,.10)'); fill.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.beginPath(); ctx.moveTo(X(0), Y(0));
      for (i = 0; i <= N; i++) ctx.lineTo(X(i / N), Y(cur[i]));
      ctx.lineTo(X(1), Y(0)); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
      ctx.beginPath(); for (i = 0; i <= N; i++) { if (i) ctx.lineTo(X(i / N), Y(cur[i])); else ctx.moveTo(X(0), Y(cur[0])); }
      ctx.strokeStyle = g; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.shadowColor = C.accent; ctx.shadowBlur = 16; ctx.stroke(); ctx.shadowBlur = 0;
      /* poignées */
      if (bez) {
        [[0, 0, hc[0], hc[1], 0], [1, 1, hc[2], hc[3], 1]].forEach(function (a) {
   ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X(a[0]), Y(a[1])); ctx.lineTo(X(a[2]), Y(a[3])); ctx.stroke();
   var on = hover === a[4] || drag === a[4], r = on ? 8.5 : 6.5;
          ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 8;
          ctx.beginPath(); ctx.arc(X(a[2]), Y(a[3]), r, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
   ctx.fillStyle = a[4] ? C.accent2 : C.accent; ctx.beginPath(); ctx.arc(X(a[2]), Y(a[3]), r - 3, 0, 7); ctx.fill();
        });
      }
      [[0, 0], [1, 1]].forEach(function (p) { ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), 3.5, 0, 7); ctx.fill(); });
      /* point de lecture */
      var p = M.clamp((t % 2.3) / 1.5, 0, 1), yv = sample(p);
      ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(X(p), Y(rng[0])); ctx.lineTo(X(p), Y(rng[1])); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(0), Y(yv)); ctx.lineTo(X(1), Y(yv)); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.shadowColor = C.accent2; ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(X(p), Y(yv), 5, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
      /* pistes */
      /* réserve la place des libellés « Courbe » / « Linéaire » à droite (46 px) */
      var lw = Math.max(0, lanes.offsetWidth - 28 - 46);
      dotA.style.transform = 'translate3d(' + (yv * lw).toFixed(2) + 'px,0,0)';
      dotB.style.transform = 'translate3d(' + (p * lw).toFixed(2) + 'px,0,0)';
    }, cv, { stage: true });

    function toCurve(e) { var r = cv.getBoundingClientRect(), L = layout; var x = e.clientX - r.left, y = e.clientY - r.top; return { x: (x - L.px) / (L.w - L.px * 2), y: rng[0] + (L.h - L.py - y) / (L.h - L.py * 2) * (rng[1] - rng[0]), sx: x, sy: y }; }
    function hit(e) {
      if (!layout || E.spring != null) return -1;
      var p = toCurve(e), best = -1, bd = 22;
      [[E.b[0], E.b[1]], [E.b[2], E.b[3]]].forEach(function (h, i) { var d = Math.hypot(layout.X(h[0]) - p.sx, layout.Y(h[1]) - p.sy); if (d < bd) { bd = d; best = i; } });
      return best;
    }
    /* survol : poignée en surbrillance */
    cv.addEventListener('mousemove', function (e) { if (drag < 0) { hover = hit(e); cv.style.cursor = hover >= 0 ? 'grab' : ''; } });
    cv.addEventListener('mouseleave', function () { if (drag < 0) hover = -1; });
    /* glisser : suivi sur toute la fenêtre (fiable dans AE) */
    dragger(cv, {
      down: function (e) { drag = hit(e); if (drag < 0) return false; cv.style.cursor = 'grabbing'; },
      move: function (e) {
        var p = toCurve(e), x = M.clamp(num(p.x, 3), 0, 1), y = M.clamp(num(p.y, 3), -1, 2);
 if (e.shiftKey) { y = Math.round(y * 20) / 20; x = Math.round(x * 20) / 20; }
        E.b[drag * 2] = x; E.b[drag * 2 + 1] = y; E.id = 'custom';
 setTarget(false); hc = E.b.slice(); syncUI();
      },
      up: function () { drag = -1; cv.style.cursor = ''; persist('ease'); markOn(gal.grid, ''); }
    });

    /* panneau */
    var pn = panel('Courbe', 'cubic-bezier');
    var ro = el('div', 'bez-readout'), ins = [0, 1, 2, 3].map(function (i) {
      var inp = el('input'); inp.inputMode = 'decimal'; inp.setAttribute('aria-label', ['Point de contrôle 1 X', 'Point de contrôle 1 Y', 'Point de contrôle 2 X', 'Point de contrôle 2 Y'][i]);
      inp.onchange = function () { var v = parseFloat(inp.value.replace(',', '.')); if (!isNaN(v)) { E.b[i] = i % 2 ? M.clamp(v, -1, 2) : M.clamp(v, 0, 1); E.id = 'custom'; E.spring = null; setTarget(false); syncUI(); persist('ease'); markOn(gal.grid, ''); } };
      inp.onkeydown = function (k) { k.stopPropagation(); if (k.key === 'Enter') inp.blur(); };
      ro.appendChild(inp); return inp;
    });
    var bounce = slider({ label: 'Rebond', min: 0, max: 0.95, step: 0.01, value: E.spring != null ? E.spring : 0.3, onInput: function (v) { E.spring = v; E.id = 'custom-spring'; setTarget(false); syncUI(); }, onEnd: function () { persist('ease'); } });
    pn.appendChild(ro); pn.appendChild(bounce.el);
    var lanes = el('div', 'lanes', '<div class="lane"><i class="a"></i><span class="tag">Courbe</span></div><div class="lane"><i class="ref"></i><span class="tag">Linéaire</span></div>');
    var dotA = $('i.a', lanes), dotB = $('i.ref', lanes);
    pn.appendChild(lanes);
    var modeSeg = seg([['out', icon('i-out') + 'Départ', 'Ralentit la sortie de la clé'], ['both', icon('i-both') + 'Les deux'], ['in', icon('i-in') + 'Arrivée', 'Ralentit l’arrivée sur la clé']], E.mode, function (v) { E.mode = v; persist('ease'); }, 'fit');
    pn.appendChild(modeSeg);
    var bs = el('div', 'btns');
    bs.appendChild(btn('Lire la clé', 'i-import', function () {
      call('readEase').then(function (r) {
        if (r.ok) { E.b = r.b.map(function (x) { return num(x); }); E.spring = null; E.id = 'custom'; setTarget(false); syncUI(); persist('ease'); toast('Courbe lue sur « ' + r.prop + ' »', 'ok'); }
 else toast(r.demo ? 'Disponible dans After Effects.' : r.error, r.demo ? 'info' : 'err');
      });
    }));
    bs.appendChild(btn('Copier', 'i-copy', function () { copyText(E.spring != null ? AL.fillExpr(AL.EXPRESSIONS[0], { bounce: E.spring }) : 'cubic-bezier(' + E.b.join(', ') + ')'); }));
    pn.appendChild(bs);
    s.appendChild(pn);

    function syncUI() {
      var sp = E.spring != null, it = find(AL.EASINGS, E.id);
      ro.style.display = sp ? 'none' : ''; bounce.el.style.display = sp ? '' : 'none';
      modeSeg.style.display = sp ? 'none' : '';
      if (sp) bounce.set(E.spring);
      ins.forEach(function (inp, i) { if (doc.activeElement !== inp) inp.value = (+E.b[i]).toFixed(2); });
      var nm = it.id === E.id ? it.name : (sp ? 'Ressort perso' : 'Courbe perso');
      nameChip.textContent = nm;
      setAction(nm, function () { return sp ? 'Expression ressort · ' + sel('layers') : sel('keys'); }, 'Appliquer', run);
    }
    function run() {
      if (E.spring != null) return call('applyEase', { expr: AL.fillExpr(AL.EXPRESSIONS[0], { bounce: E.spring }) }).then(function (r) { if (r.ok) r.msg = 'Ressort appliqué · ' + plural(r.props, 'propriété'); return r; });
      var lin = E.b[0] === 0 && E.b[1] === 0 && E.b[2] === 1 && E.b[3] === 1;
      return call('applyEase', { b: E.b, mode: E.mode, linear: lin }).then(function (r) { if (r.ok) r.msg = plural(r.keys, 'clé') + ' · ' + plural(r.props, 'propriété'); return r; });
    }

    s.appendChild(label('Presets'));
    var gal = gallery('ease', AL.EASINGS, function (th, it) {
      var c = el('canvas'); th.appendChild(c);
      var fn = it.spring != null ? M.spring(it.spring) : M.bezier.apply(null, it.b);
      addLoop(function (t) { drawCurveThumb(c, fn, t < 0 ? null : M.clamp((t % 2.2) / 1.4, 0, 1)); }, c, { thumb: true });
    }, function (it) {
      if (it.spring != null) { E.spring = it.spring; } else { E.spring = null; E.b = it.b.slice(); }
      E.id = it.id; setTarget(false); syncUI(); persist('ease');
    }, E.id);
    s.appendChild(gal.el);
    syncUI();
    return s;
  };

  /* ---------------- 2 · TEXTE ---------------- */
  RENDER.text = function () {
    var s = el('div'), T = S.text, P = find(AL.TEXT, T.id);
    s.appendChild(head('Texte', 'Animations de texte posées en animateurs natifs : modifiables, sans plug-in, timing exact.'));
    var sg = stage(186), sc = sg.sc, demo = el('div', 'demo-text');
    sc.appendChild(demo); var nm = chip(sc, 'tl', P.name); hudPlay(sc); var sb = scrub(sc);
    s.appendChild(sg.st);
    var units = [], fs = 34, tl;
    function rebuild() {
      units = buildText(demo, T.sample, P.unit);
      fs = parseFloat(getComputedStyle(demo).fontSize) || 34;
      demo.style.perspective = P.props.rotX ? '400px' : '';
      tl = textTL(P, units.length, T.mode, T.speed); nm.textContent = P.name;
    }
    rebuild();
    addLoop(function (t) {
      for (var i = 0; i < units.length; i++) applyUnit(units[i], P.props, tl.at(i, t), fs);
      sb.style.setProperty('--p', ((t % tl.cyc) / tl.cyc).toFixed(4));
    }, sc, { stage: true });

    var pn = panel('Options');
    var inp = el('input', 'field'); inp.value = T.sample; inp.placeholder = 'Texte d’aperçu'; inp.setAttribute('aria-label', 'Texte d’aperçu');
    inp.oninput = function () { T.sample = inp.value || ' '; rebuild(); persist('text'); };
    inp.onkeydown = function (e) { e.stopPropagation(); };
    pn.appendChild(inp);
    pn.appendChild(seg([['in', icon('i-in') + 'Entrée'], ['out', icon('i-out') + 'Sortie'], ['both', icon('i-both') + 'Les deux']], T.mode, function (v) { T.mode = v; rebuild(); clock.st = 0; persist('text'); }, 'fit'));
    pn.appendChild(seg([['layer', 'Début / fin du calque', 'L’animation suit le calque si tu le déplaces'], ['time', 'Indicateur de temps', 'Démarre à l’instant courant']], T.at, function (v) { T.at = v; persist('text'); }, 'fit sm'));
    var sp = slider({ label: 'Vitesse', min: 0.25, max: 3, step: 0.05, value: T.speed, fmt: FMT.mul, onInput: function (v) { T.speed = v; rebuild(); }, onEnd: function () { persist('text'); } });
    var sq = slider({ label: 'Décalage entre calques', min: 0, max: 30, step: 1, value: T.seq, fmt: FMT.fr, onInput: function (v) { T.seq = v; }, onEnd: function () { persist('text'); } });
    pn.appendChild(sp.el); pn.appendChild(sq.el);
    s.appendChild(pn);

    function act() {
      setAction(P.name, function () { return sel('text'); }, 'Appliquer', function () {
 var parts = [];
        if (T.mode !== 'out') parts.push({ name: 'AppleLAB In · ' + P.name, unit: P.unit, props: P.props, expr: textExpr(P, false, T.at, T.speed), at: T.at, out: false });
        if (T.mode !== 'in') parts.push({ name: 'AppleLAB Out · ' + P.name, unit: P.unit, props: P.props, expr: textExpr(P, true, T.at, T.speed), at: T.at, out: true });
        return call('applyText', { parts: parts, threeD: !!P.props.rotX, seq: T.seq, anchor: 1 }).then(function (r) { if (r.ok) r.msg = P.name + ' · ' + plural(r.layers, 'calque'); return r; });
      });
    }
    s.appendChild(label('Presets'));
    s.appendChild(gallery('text', AL.TEXT, function (th, it) {
      var box = el('div', 'mini-text'); th.appendChild(box);
      var us = buildText(box, it.unit === 'chars' ? 'Apple' : it.unit === 'words' ? 'Hi Lab' : 'Lab', it.unit), f = 18, ttl = textTL(it, us.length, 'in', 1);
      if (it.props.rotX) box.style.perspective = '200px';
      addLoop(function (t) { for (var i = 0; i < us.length; i++) applyUnit(us[i], it.props, ttl.at(i, t), f); }, box, { thumb: true });
    }, function (it) { T.id = it.id; P = it; rebuild(); clock.st = 0; act(); persist('text'); }, T.id).el);
    act();
    return s;
  };

  /* ---------------- 3 · TRANSITIONS ---------------- */
  function tileHTML() { return '<span class="tile-ic">' + icon('i-glass') + '</span><b>AppleLAB</b>'; }
  RENDER.trans = function () {
    var s = el('div'), T = S.trans, P = find(AL.TRANSITIONS, T.id);
    s.appendChild(head('Transitions', 'Entrées et sorties en vraies images clés, avec easing réglé. Une ou plusieurs couches à la fois.'));
    var sg = stage(186), sc = sg.sc, tile = el('div', 'tile', tileHTML());
    sc.appendChild(tile); var nm = chip(sc, 'tl', P.name); hudPlay(sc); var sb = scrub(sc);
    s.appendChild(sg.st);
    var tl = transTL(P, T.dur, T.mode);
    addLoop(function (t) {
      var st = tl.at(t); transPose(tile, P.tracks, st.a, sc.clientHeight, T.dir, st.i);
      sb.style.setProperty('--p', ((t % tl.cyc) / tl.cyc).toFixed(4));
    }, sc, { stage: true });
    function re() { tl = transTL(P, T.dur, T.mode); nm.textContent = P.name; dirRow.style.display = P.dir ? '' : 'none'; tile.style.webkitMaskImage = tile.style.maskImage = ''; }

    var pn = panel('Options');
    pn.appendChild(seg([['in', icon('i-in') + 'Entrée'], ['out', icon('i-out') + 'Sortie'], ['both', icon('i-both') + 'Les deux']], T.mode, function (v) { T.mode = v; re(); clock.st = 0; persist('trans'); }, 'fit'));
    var dirRow = seg([['up', '<svg style="transform:rotate(0)"><use href="#i-arrow"/></svg>', 'Vers le haut'], ['down', '<svg style="transform:rotate(180deg)"><use href="#i-arrow"/></svg>', 'Vers le bas'], ['left', '<svg style="transform:rotate(-90deg)"><use href="#i-arrow"/></svg>', 'Vers la gauche'], ['right', '<svg style="transform:rotate(90deg)"><use href="#i-arrow"/></svg>', 'Vers la droite']], T.dir, function (v) { T.dir = v; clock.st = 0; persist('trans'); }, 'fit');
    pn.appendChild(dirRow);
    pn.appendChild(slider({ label: 'Durée', min: 0.1, max: 3, step: 0.05, value: T.dur, fmt: FMT.sec, onInput: function (v) { T.dur = v; re(); }, onEnd: function () { persist('trans'); } }).el);
    pn.appendChild(slider({ label: 'Décalage entre calques', min: 0, max: 30, step: 1, value: T.seq, fmt: FMT.fr, onInput: function (v) { T.seq = v; }, onEnd: function () { persist('trans'); } }).el);
    pn.appendChild(seg([['layer', 'Début / fin du calque'], ['time', 'Indicateur de temps']], T.at, function (v) { T.at = v; persist('trans'); }, 'fit sm'));
    s.appendChild(pn);

    function act() {
      setAction(P.name, function () { return sel('layers'); }, 'Appliquer', function () {
        return call('applyTransition', { tracks: P.tracks, b: P.b, dir: P.dir ? T.dir : 'up', dur: T.dur, mode: T.mode, at: T.at, seq: T.seq }).then(function (r) { if (r.ok) r.msg = P.name + ' · ' + plural(r.layers, 'calque'); return r; });
      });
    }
    s.appendChild(label('Presets'));
    s.appendChild(gallery('trans', AL.TRANSITIONS, function (th, it) {
      var b = el('div', 'mini-box'); th.appendChild(b);
      var ttl = transTL(it, 0.6, 'both');
      addLoop(function (t) { var st = ttl.at(t); transPose(b, it.tracks, st.a, 66, 'up', st.i); }, b, { thumb: true });
    }, function (it) { T.id = it.id; P = it; re(); clock.st = 0; act(); persist('trans'); }, T.id).el);
    re(); act();
    return s;
  };

  /* ---------------- 4 · LIQUID GLASS ---------------- */
  RENDER.glass = function () {
    var s = el('div'), G = S.glass;
    s.appendChild(head('Liquid Glass', 'Crée un vrai verre liquide dans ta compo : réfraction, givre, reflets. Tout reste animable.'));
    var sg = stage(214), sc = sg.sc;
    sc.innerHTML = '<div class="glass-scene"><i class="orb"></i><div class="bgtext">Liquid<br>Glass</div></div>';
    var obj = el('div', 'lg-obj', '<div class="lg-tint"></div><div class="lg-sheen"></div><div class="lg-label">' + icon('i-glass') + 'AppleLAB</div>');
    obj.setAttribute('data-reflect', '');
    sc.appendChild(obj); chip(sc, 'tl', 'Glisse le verre');
    s.appendChild(sg.st);
    var pos = { x: 0.5, y: 0.5 }, pend = false;
    function paint() {
      pend = false;
      var H = sc.clientHeight || 214, w = Math.min(G.w * H, sc.clientWidth - 8), h = G.h * H, r = Math.min(w, h) / 2 * G.round / 100;
      obj.style.width = w + 'px'; obj.style.height = h + 'px'; obj.style.borderRadius = r + 'px';
      obj.style.left = (pos.x * 100) + '%'; obj.style.top = (pos.y * 100) + '%';
      var blur = (G.frost / 100 * Math.min(w, h) * 0.12).toFixed(1);
      if (S.settings.refraction) {
        lensFilter('lgp', w, h, r, Math.min(w, h) * (0.12 + G.refr / 100 * 0.3), (G.refr * 0.9).toFixed(1));
        setBackdrop(obj, 'url(#lgp) blur(' + blur + 'px) saturate(170%) brightness(1.04)');
      } else setBackdrop(obj, 'blur(' + blur + 'px) saturate(170%) brightness(1.04)');
      var rgb = hexRgb(G.color).map(function (x) { return Math.round(x * 255); }).join(',');
      $('.lg-tint', obj).style.background = 'rgba(' + rgb + ',' + (G.tint / 100 * 0.9).toFixed(3) + ')';
      var e = G.edge / 100;
      $('.lg-sheen', obj).style.background = 'radial-gradient(120px 80px at var(--mx) var(--my), rgba(255,255,255,' + (e * 0.35).toFixed(3) + '), transparent 70%), linear-gradient(140deg, rgba(255,255,255,' + (e * 0.45).toFixed(3) + '), transparent 42%)';
      $('.lg-sheen', obj).style.boxShadow = 'inset 0 0 0 1px rgba(255,255,255,' + (e * 0.7).toFixed(3) + '), inset 0 1.5px 1px rgba(255,255,255,' + (e * 0.9).toFixed(3) + '), inset 0 -10px 20px -12px rgba(255,255,255,' + (e * 0.5).toFixed(3) + ')';
      obj.style.boxShadow = '0 ' + (G.shadow * 0.18).toFixed(1) + 'px ' + (G.shadow * 0.5).toFixed(1) + 'px rgba(0,0,0,' + (G.shadow / 100 * 0.55).toFixed(3) + ')';
      $('.lg-label', obj).style.opacity = h > 34 ? 1 : 0;
      ptr.moved = true;
    }
    function repaint() { if (!pend) { pend = true; requestAnimationFrame(paint); } }
    onMount(paint);
    resizeQ.push(repaint);
    var dg = null;
    dragger(obj, {
      down: function (e) { dg = { x: e.clientX, y: e.clientY, p: { x: pos.x, y: pos.y } }; obj.classList.add('grab'); },
      move: function (e) {
        pos.x = M.clamp(dg.p.x + (e.clientX - dg.x) / sc.clientWidth, 0.05, 0.95); pos.y = M.clamp(dg.p.y + (e.clientY - dg.y) / sc.clientHeight, 0.08, 0.92);
        obj.style.left = (pos.x * 100) + '%'; obj.style.top = (pos.y * 100) + '%'; ptr.moved = true;
      },
      up: function () { dg = null; obj.classList.remove('grab'); }
    });

    var pn = panel('Réglages du verre'), sliders = {};
    AL.GLASS_PARAMS.forEach(function (p) {
      var sl = slider({ label: p.l, min: p.min, max: p.max, step: p.step, value: G[p.k], fmt: p.fmt === 'pct' ? FMT.pct : null, onInput: function (v) { G[p.k] = v; G.id = 'custom'; repaint(); }, onEnd: function () { persist('glass'); markOn(gal.grid, ''); } });
      sliders[p.k] = sl;
    });
    var two = el('div', 'split2'); two.appendChild(sliders.w.el); two.appendChild(sliders.h.el); pn.appendChild(two);
    ['round', 'frost', 'refr', 'tint', 'edge', 'shadow'].forEach(function (k) { pn.appendChild(sliders[k].el); });
    var col = colorInput(G.color, function (v) { G.color = v; repaint(); persist('glass'); }, 'Couleur de teinte');
    pn.appendChild(row('Couleur de teinte', col));
    pn.appendChild(row('Envelopper le calque sélectionné', sw(G.wrap, function (v) { G.wrap = v; persist('glass'); act(); }), 'Taille et place le verre derrière le calque (ex. un texte)'));
    var bs = el('div', 'btns');
    bs.appendChild(btn('Mettre à jour la sélection', 'i-sync', function () {
      var o = copy(G); o.color = hexRgb(G.color);
      call('updateGlass', o).then(function (r) { if (r.ok) toast('Verre mis à jour', 'ok'); else toast(r.demo ? 'Disponible dans After Effects.' : r.error, r.demo ? 'info' : 'err'); });
    }));
    pn.appendChild(bs);
    s.appendChild(pn);

    function act() {
      var it = find(AL.GLASS, G.id);
      setAction(it.id === G.id ? it.name : 'Verre perso', function () { return G.wrap ? sel('layers') : sel('comp'); }, 'Créer', function () {
        var o = copy(G); o.color = hexRgb(G.color);
 return call('createGlass', o).then(function (r) { if (r.ok) r.msg = '« ' + r.name + ' » créé'; return r; });
      });
    }
    s.appendChild(label('Presets'));
    var gal = gallery('glass', AL.GLASS, function (th, it) {
      th.innerHTML = '<div class="glass-scene mini"><i class="orb"></i><div class="bgtext">Aa</div></div>';
      var g = el('div', 'mini-glass'), H = 66, w = Math.min(it.w * H * 1.4, 100), h = it.h * H * 1.4, r = Math.min(w, h) / 2 * it.round / 100;
      g.style.cssText = 'width:' + w + 'px;height:' + h + 'px;border-radius:' + r + 'px;background:rgba(' + hexRgb(it.color).map(function (x) { return Math.round(x * 255); }).join(',') + ',' + (it.tint / 100 * 0.9) + ');-webkit-backdrop-filter:blur(' + (it.frost / 100 * 6 + 0.5) + 'px) saturate(160%);backdrop-filter:blur(' + (it.frost / 100 * 6 + 0.5) + 'px) saturate(160%);box-shadow:inset 0 0 0 1px rgba(255,255,255,' + (it.edge / 100 * 0.7) + '),inset 0 1px 1px rgba(255,255,255,' + (it.edge / 100) + '),0 4px 10px rgba(0,0,0,' + (it.shadow / 100 * 0.5) + ')';
      th.appendChild(g);
    }, function (it) {
      Object.keys(it).forEach(function (k) { if (k !== 'name' && k !== 'tag') G[k] = it[k]; });
      AL.GLASS_PARAMS.forEach(function (p) { sliders[p.k].set(G[p.k]); });
      col.style.background = G.color; $('input', col).value = G.color;
      repaint(); act(); persist('glass');
    }, G.id);
    s.appendChild(gal.el);
    act();
    return s;
  };

  /* ---------------- 5 · STYLES ---------------- */
  RENDER.style = function () {
    var s = el('div'), T = S.style, P = find(AL.STYLES, T.id);
    s.appendChild(head('Styles', 'Des looks prêts à l’emploi, construits avec des effets natifs empilables.'));
    var sg = stage(170), sc = sg.sc;
    sc.classList.add('style-screen');
    var demo = el('div', 'style-demo', 'AppleLAB'); sc.appendChild(demo); var nm = chip(sc, 'tl', P.name);
    s.appendChild(sg.st);
    function paint() {
      demo.className = 'style-demo st-' + P.id; nm.textContent = P.name;
      demo.style.setProperty('--a', T.a); demo.style.setProperty('--b', T.b);
      demo.style.transform = 'scale(' + (0.96 + T.k * 0.08) + ')';
      cA.style.display = P.colors ? '' : 'none'; cB.style.display = P.colors > 1 ? '' : 'none';
    }
    var pn = panel('Options');
    pn.appendChild(slider({ label: 'Intensité', min: 0, max: 1, step: 0.01, value: T.k, fmt: FMT.pct, onInput: function (v) { T.k = v; paint(); }, onEnd: function () { persist('style'); } }).el);
    var cA = row('Couleur principale', colorInput(T.a, function (v) { T.a = v; paint(); persist('style'); }, 'Couleur principale'));
    var cB = row('Couleur secondaire', colorInput(T.b, function (v) { T.b = v; paint(); persist('style'); }, 'Couleur secondaire'));
    pn.appendChild(cA); pn.appendChild(cB);
    s.appendChild(pn);
    function act() {
      setAction(P.name, function () { return sel('layers'); }, 'Appliquer', function () {
        return call('applyStyle', { id: P.id, k: T.k, a: hexRgb(T.a), b: hexRgb(T.b) }).then(function (r) { if (r.ok) r.msg = P.name + ' · ' + plural(r.layers, 'calque'); return r; });
      });
    }
    s.appendChild(label('Presets'));
    s.appendChild(gallery('style', AL.STYLES, function (th, it) {
      th.classList.add('style-screen');
      var d = el('div', 'style-demo st-' + it.id, 'Aa'); d.style.setProperty('--a', T.a); d.style.setProperty('--b', T.b); th.appendChild(d);
    }, function (it) { T.id = it.id; P = it; paint(); act(); persist('style'); }, T.id).el);
    paint(); act();
    return s;
  };

  /* ---------------- 6 · SHAKES ---------------- */
  RENDER.shake = function () {
    var s = el('div'), K = S.shake;
    s.appendChild(head('Shakes', 'Tremblements pilotés par curseurs : amplitude, fréquence et rotation restent animables dans AE.'));
    var sg = stage(186), sc = sg.sc;
    sc.classList.add('shake-screen');
    var tile = el('div', 'tile', tileHTML()), cv = el('canvas', 'trace');
    sc.appendChild(cv); sc.appendChild(tile); var nm = chip(sc, 'tl', K.name); hudPlay(sc);
    s.appendChild(sg.st);
    var hist = [], HN = 140;
    addLoop(function (t) {
      var H = sc.clientHeight, k = H / 1080 * 2.4, o = shakeAt(K, t);
      tile.style.transform = 'translate3d(' + (o.x * k).toFixed(2) + 'px,' + (o.y * k).toFixed(2) + 'px,0) rotate(' + o.r.toFixed(2) + 'deg) scale(' + o.s.toFixed(4) + ')';
      tile.style.filter = K.mblur && K.type !== 'pulse' && K.type !== 'float' ? 'blur(' + Math.min(3, Math.abs(o.x - (hist.length ? hist[hist.length - 1] : 0)) * k * 0.15).toFixed(2) + 'px)' : '';
      hist.push(K.type === 'pulse' ? (o.s - 1) * 100 : o.x); if (hist.length > HN) hist.shift();
      var f = fitCanvas(cv), ctx = f.ctx, mx = 0.0001;
      hist.forEach(function (v) { mx = Math.max(mx, Math.abs(v)); });
      var g = ctx.createLinearGradient(0, 0, f.w, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, C.accent2);
      ctx.strokeStyle = g; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.beginPath();
      hist.forEach(function (v, i) { var x = i / (HN - 1) * f.w, y = f.h * 0.82 - v / mx * f.h * 0.1; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.stroke();
    }, sc, { stage: true });

    var pn = panel('Réglages'), sl = {};
    [['amp', 'Amplitude', 0, 150, 0.5, ' px'], ['freq', 'Fréquence', 0.1, 30, 0.1, ' Hz'], ['rot', 'Rotation', 0, 10, 0.1, '°'], ['decay', 'Amorti', 0, 15, 0.1, '']].forEach(function (d) {
      sl[d[0]] = slider({ label: d[1], min: d[2], max: d[3], step: d[4], value: K[d[0]], unit: d[5], onInput: function (v) { K[d[0]] = v; }, onEnd: function () { persist('shake'); } });
      pn.appendChild(sl[d[0]].el);
    });
    pn.appendChild(seg([['layer', 'Calques sélectionnés'], ['adjust', 'Calque d’effets', 'Secoue toute la compo en dessous']], K.target, function (v) { K.target = v; persist('shake'); act(); }, 'fit sm'));
    pn.appendChild(row('Flou de mouvement', sw(K.mblur, function (v) { K.mblur = v; persist('shake'); })));
    s.appendChild(pn);
    function act() {
      nm.textContent = K.name;
      setAction(K.name, function () { return K.target === 'adjust' ? sel('comp') : sel('layers'); }, 'Appliquer', function () {
        return call('applyShake', { type: K.type, amp: K.amp, freq: K.freq, rot: K.rot, decay: K.decay, target: K.target, mblur: K.mblur, name: K.name }).then(function (r) { if (r.ok) r.msg = K.name + ' · ' + plural(r.layers, 'calque'); return r; });
      });
    }
    s.appendChild(label('Presets'));
    s.appendChild(gallery('shake', AL.SHAKES, function (th, it) {
      var b = el('div', 'mini-box'); th.appendChild(b);
      addLoop(function (t) { var o = shakeAt(it, t < 0 ? 0 : t), k = 66 / 1080 * 3; b.style.transform = 'translate3d(' + (o.x * k).toFixed(2) + 'px,' + (o.y * k).toFixed(2) + 'px,0) rotate(' + o.r.toFixed(2) + 'deg) scale(' + o.s.toFixed(3) + ')'; }, b, { thumb: true });
    }, function (it) {
      ['id', 'name', 'tag', 'type', 'amp', 'freq', 'rot', 'decay'].forEach(function (k) { K[k] = it[k]; });
      ['amp', 'freq', 'rot', 'decay'].forEach(function (k) { sl[k].set(K[k]); });
      hist.length = 0; act(); persist('shake');
    }, K.id).el);
    act();
    return s;
  };

  /* ---------------- 7 · EXPRESSIONS ---------------- */
  var TARGET_L = { any: 'Propriété sélectionnée', position: 'Position', scale: 'Échelle', rotation: 'Rotation', opacity: 'Opacité', text: 'Texte source' };
  RENDER.expr = function () {
    var s = el('div'), X = S.expr, ex = find(AL.EXPRESSIONS, X.id), vals = exprVals(ex);
    s.appendChild(head('Expressions', 'Une bibliothèque d’expressions réglables, appliquées en un clic sur la bonne propriété.'));
    var sg = stage(170), sc = sg.sc, box = el('div', 'tile xbox', tileHTML()), ghost = el('div', 'tile xbox ghost', tileHTML()), txt = el('div', 'xtext');
    sc.appendChild(ghost); sc.appendChild(box); sc.appendChild(txt); var nm = chip(sc, 'tl', ex.name); var tg = chip(sc, 'bl', TARGET_L[ex.target]); hudPlay(sc);
    s.appendChild(sg.st);
    addLoop(function (t) {
      var f = EXPV[ex.id], st = f ? f(t, vals) : {}, H = sc.clientHeight;
      var isTxt = st.txt != null;
      box.style.display = isTxt ? 'none' : ''; txt.style.display = isTxt ? '' : 'none';
      if (isTxt) { if (txt.textContent !== st.txt) txt.textContent = st.txt; }
      else poseBox(box, st, H);
      ghost.style.display = st.f ? '' : 'none';
      if (st.f) poseBox(ghost, st.f, H);
    }, sc, { stage: true });

    var pn = panel(ex.name, ex.tag), desc = el('p', 'desc', esc(ex.desc)), ctrls = el('div', 'rows'), code = el('pre', 'code');
    pn.appendChild(desc); pn.appendChild(ctrls); pn.appendChild(code);
    var bs = el('div', 'btns'); bs.appendChild(btn('Copier l’expression', 'i-copy', function () { copyText(AL.fillExpr(ex, vals)); })); pn.appendChild(bs);
    s.appendChild(pn);
    function renderCode() { code.innerHTML = highlight(AL.fillExpr(ex, vals)); }
    function store() { X.vals[ex.id] = vals; persist('expr'); }
    function build() {
      $('h3', pn).innerHTML = esc(ex.name) + '<span class="pill">' + esc(ex.tag) + '</span>';
      desc.textContent = ex.desc; ctrls.innerHTML = ''; nm.textContent = ex.name; tg.textContent = TARGET_L[ex.target];
      ex.params.forEach(function (p) {
        if (p.type === 'choice') { var sgc = seg(p.options, vals[p.k], function (v) { vals[p.k] = v; renderCode(); store(); }, 'fit sm'); ctrls.appendChild(sgc); onMount(function () { sgc.__place(true); }); flushMount(); }
        else if (p.type === 'text') {
   var i = el('input', 'field'); i.placeholder = p.l; i.value = vals[p.k] || ''; i.setAttribute('aria-label', p.l);
          i.oninput = function () { vals[p.k] = i.value.replace(/["\\]/g, ''); renderCode(); store(); }; i.onkeydown = function (e) { e.stopPropagation(); };
   ctrls.appendChild(row(p.l, i));
        } else ctrls.appendChild(slider({ label: p.l, min: p.min, max: p.max, step: p.step, value: vals[p.k], onInput: function (v) { vals[p.k] = v; renderCode(); }, onEnd: store }).el);
      });
      renderCode();
      setAction(ex.name, function () { return ex.target === 'any' ? 'Sur la propriété sélectionnée' : TARGET_L[ex.target] + ' · ' + sel('layers'); }, 'Appliquer', function () {
        return call('applyExpr', { code: AL.fillExpr(ex, vals), target: ex.target }).then(function (r) { if (r.ok) r.msg = ex.name + ' · ' + plural(r.props, 'propriété'); return r; });
      });
    }
    s.appendChild(label('Bibliothèque'));
    s.appendChild(gallery('expr', AL.EXPRESSIONS, function (th, it) {
      var v = exprVals(it), f = EXPV[it.id];
      if (it.target === 'text') { var tx = el('div', 'mini-text'); th.appendChild(tx); addLoop(function (t) { var st = f(t < 0 ? 1.8 : t, v); if (tx.textContent !== st.txt) tx.textContent = st.txt; }, tx, { thumb: true }); return; }
      var b = el('div', 'mini-box'); th.appendChild(b);
      addLoop(function (t) { poseBox(b, f(t < 0 ? 0.6 : t, v), 66); }, b, { thumb: true });
    }, function (it) { X.id = it.id; ex = it; vals = exprVals(ex); build(); persist('expr'); }, X.id).el);
    build();
    return s;
  };

  /* ---------------- 8 · RÉGLAGES ---------------- */
  RENDER.settings = function () {
    var s = el('div'), st = S.settings;
    s.appendChild(head('Réglages', 'Thème, verre, mouvement : AppleLAB s’adapte à ta façon de travailler.'));
    var pt = panel('Thème'), grid = el('div', 'themes');
    AL.THEMES.forEach(function (th) {
      var b = el('button', 'theme glass' + (S.theme === th.id ? ' on' : ''), '<div class="sw" style="background:linear-gradient(135deg,' + th.sw.join(',') + ')"></div><span>' + th.name + '</span>');
      b.onclick = function () { $$('.theme', grid).forEach(function (x) { x.classList.toggle('on', x === b); }); setTheme(th.id); };
      grid.appendChild(b);
    });
    pt.appendChild(grid); s.appendChild(pt);

    var pg = panel('Verre liquide');
    pg.appendChild(slider({ label: 'Densité du verre', min: 0, max: 1, step: 0.01, value: st.glass, fmt: FMT.pct, onInput: function (v) { st.glass = v; applySettings(); }, onEnd: saveSettings }).el);
    pg.appendChild(slider({ label: 'Flou', min: 6, max: 48, step: 1, value: st.blur, unit: ' px', onInput: function (v) { st.blur = v; applySettings(); }, onEnd: saveSettings }).el);
    pg.appendChild(row('Réfraction réelle', sw(st.refraction, function (v) { st.refraction = v; applySettings(); saveSettings(); }), 'Déformation optique du fond (désactive-la si l’affichage est lent)'));
    pg.appendChild(row('Reflets dynamiques', sw(st.reflections, function (v) { st.reflections = v; applySettings(); saveSettings(); })));
    pg.appendChild(row('Halo du curseur', sw(st.cursorGlow, function (v) { st.cursorGlow = v; applySettings(); saveSettings(); })));
    s.appendChild(pg);

    var pi = panel('Interface');
    pi.appendChild(row('Loupe du dock', sw(st.magnify, function (v) { st.magnify = v; saveSettings(); $$('.dock-btn').forEach(function (b) { b.style.setProperty('--lift', 0); }); })));
    pi.appendChild(row('Aperçus des presets en continu', sw(st.autoplay, function (v) { st.autoplay = v; saveSettings(); })));
    pi.appendChild(row('Réduire les animations', sw(st.motion === 'reduced', function (v) { st.motion = v ? 'reduced' : 'full'; applySettings(); saveSettings(); })));
    s.appendChild(pi);

    var pk = panel('Raccourcis');
    [['1 – 8', 'Sections'], ['← →', 'Section précédente / suivante'], ['⌘ / Ctrl + Entrée', 'Appliquer'], ['Espace', 'Lecture / pause de l’aperçu'], ['/', 'Rechercher un preset'], ['Maj + glisser', 'Réglage fin (curseurs, courbe)'], ['Double-clic', 'Valeur par défaut'], ['Alt + molette', 'Pas à pas']].forEach(function (k) {
      pk.appendChild(row(k[1], el('span', 'kbd', esc(k[0]))));
    });
    s.appendChild(pk);

    var pc = panel('Calques');
    pc.appendChild(el('p', 'desc', 'Retire des calques sélectionnés tout ce qu’AppleLAB a ajouté (effets « AL », animateurs, expressions). Les images clés de transition restent.'));
    var bs = el('div', 'btns');
    bs.appendChild(btn('Nettoyer la sélection', 'i-broom', function () { call('removeAll').then(function (r) { if (r.ok) toast(plural(r.removed, 'élément') + ' retiré' + (r.removed > 1 ? 's' : ''), 'ok'); else toast(r.demo ? 'Disponible dans After Effects.' : r.error, r.demo ? 'info' : 'err'); }); }));
    bs.appendChild(btn('Réinitialiser', 'i-replay', function () { S.settings = Object.assign({}, AL.SETTINGS_DEFAULT); saveSettings(); applySettings(); setTheme('aurora'); go('settings', true); toast('Préférences réinitialisées', 'ok'); }));
    pc.appendChild(bs); s.appendChild(pc);
    s.appendChild(el('div', 'about reveal', '<b>AppleLAB ' + AL.VERSION + '</b><br>After Effects 2022 et plus · effets 100 % natifs<br>' + (CONNECTED ? 'Connecté à After Effects' : 'Mode démo (navigateur)')));
    setAction('', null, '', null);
    return s;
  };

  /* =====================================================================
     Navigation
     ===================================================================== */
  var secEl = null, leaveT = null, subT = null;
  function flushMount() { var q = mountQ.splice(0); requestAnimationFrame(function () { q.forEach(function (f) { try { f(); } catch (e) { } }); }); }
  function go(id, force) {
    if (!RENDER[id]) id = 'ease';
    if (id === S.sec && secEl && !force) return;
    var oi = idx(S.sec), ni = idx(id), dir = ni >= oi ? 1 : -1;
    S.sec = id; save('sec', id);
    if (oi !== ni) nav.target += dir * 140;
    html.style.setProperty('--nx', ((ni / (SECTIONS.length - 1) - 0.5) * 2).toFixed(3));
    updateDock();
    var sub = $('#sectionSub');
    if (subT) clearTimeout(subT);
    sub.classList.add('swap');
    subT = setTimeout(function () { sub.textContent = SECTIONS[ni].name + ' · ' + SECTIONS[ni].sub; sub.classList.remove('swap'); }, 180);
    var view = $('#view');
    function build() {
      leaveT = null;
      clearLoops(); playBtns = []; mountQ = []; resizeQ = [];
      view.innerHTML = ''; view.scrollTop = 0;
      var s = RENDER[id](); s.classList.add('section'); s.style.setProperty('--dir', dir);
      $$('.reveal', s).forEach(function (e, i) { e.style.setProperty('--i', Math.min(i, 10)); });
      view.appendChild(s); secEl = s;
      refreshGlass(); flushMount();
    }
    /* un changement de section rapide annule la transition précédente au lieu d'empiler deux builds */
    if (leaveT) { clearTimeout(leaveT); leaveT = null; }
    if (secEl && !force && S.settings.motion !== 'reduced') { secEl.style.setProperty('--dir', dir); secEl.classList.add('leave'); leaveT = setTimeout(build, 170); }
    else build();
  }
  function buildDock() {
    var d = $('#dock');
    SECTIONS.forEach(function (s, i) {
      if (s.id === 'settings') d.appendChild(el('span', 'dock-sep'));
      var b = el('button', 'dock-btn', icon(s.icon) + '<i class="dot"></i>');
      b.dataset.sec = s.id; b.dataset.tip = s.name + '  ·  ' + (i + 1); b.setAttribute('aria-label', s.name);
      b.onclick = function () { go(s.id); };
      d.appendChild(b);
    });
    d.addEventListener('pointermove', function (e) {
      if (!S.settings.magnify || S.settings.motion === 'reduced') return;
      $$('.dock-btn', d).forEach(function (b) { var r = b.getBoundingClientRect(), dd = Math.abs(e.clientX - (r.left + r.width / 2)); b.style.setProperty('--lift', Math.max(0, 1 - dd / 85).toFixed(3)); });
    });
    d.addEventListener('pointerleave', function () { $$('.dock-btn', d).forEach(function (b) { b.style.setProperty('--lift', 0); }); });
  }
  function updateDock() {
    var b = $('.dock-btn[data-sec="' + S.sec + '"]');
    $$('.dock-btn').forEach(function (x) { x.classList.toggle('on', x === b); });
    if (b) moveBlob($('#dockBlob'), b.offsetLeft - 2, b.offsetWidth + 4);
  }

  /* =====================================================================
     Thème & réglages
     ===================================================================== */
  function setTheme(id) { S.theme = id; html.setAttribute('data-theme', id); save('theme', id); applySettings(); setTimeout(readColors, 30); readColors(); }
  function saveSettings() { save('settings', S.settings); }
  function applySettings() {
    var st = S.settings, pearl = S.theme === 'pearl';
    html.style.setProperty('--glass-alpha', (pearl ? 0.28 + st.glass * 0.28 : 0.03 + st.glass * 0.16).toFixed(3));
    html.style.setProperty('--glass-blur', st.blur + 'px');
    body.classList.toggle('no-reflect', !st.reflections);
    body.classList.toggle('no-cursor', !st.cursorGlow);
    body.classList.toggle('reduced', st.motion === 'reduced');
    applyChrome(); ptr.moved = true;
    if (S.sec === 'glass' && secEl) { var o = $('.lg-obj'); if (o) go('glass', true); }
  }

  /* =====================================================================
     Info After Effects
     ===================================================================== */
  function setStatus() {
    var s = $('#status'), t = $('#statusText');
    s.classList.remove('ok', 'off');
    if (!CONNECTED) { t.textContent = 'Mode démo'; return; }
    var i = S.info;
    if (!i || !i.comp) { s.classList.add('off'); t.textContent = 'Aucune composition'; }
    else { s.classList.add('ok'); t.textContent = i.comp.name + ' · ' + plural(i.layers.length, 'calque'); }
  }
  var infoBusy = false;
  function refreshInfo() {
    if (!CONNECTED) { setStatus(); return; }
    if (infoBusy) return; infoBusy = true;
    call('info').then(function (r) { infoBusy = false; if (r && r.ok) { S.info = r; setStatus(); updateSub(); } });
  }

  /* =====================================================================
     Démarrage
     ===================================================================== */
  function boot() {
    html.setAttribute('data-theme', S.theme);
    readColors(); buildDock(); applySettings(); initTips();
    go(S.sec, true);
    requestAnimationFrame(function () { updateDock(); body.classList.remove('booting'); });
    setTimeout(applyChrome, 450);

    $('#applyBtn').addEventListener('click', applyNow);
    $('#applyBtn').addEventListener('mousedown', function (e) {
      var b = e.currentTarget, r = b.getBoundingClientRect(), rp = el('span', 'ripple'), d = Math.max(r.width, r.height);
      rp.style.width = rp.style.height = d + 'px'; rp.style.left = (e.clientX - r.left - d / 2) + 'px'; rp.style.top = (e.clientY - r.top - d / 2) + 'px';
      b.appendChild(rp); setTimeout(function () { rp.remove(); }, 700);
    });
    $('#status').addEventListener('click', function () { refreshInfo(); if (!CONNECTED) toast('Ouvre AppleLAB dans After Effects : Fenêtre › Extensions › AppleLAB', 'info'); });

    /* halo : suit la souris avec inertie et s'efface quand elle s'arrête */
    var light = $('.cursor-light'), lp = { x: -999, y: -999, on: false }, idleT = null;
    doc.addEventListener('mousemove', function (e) {
      ptr.x = e.clientX; ptr.y = e.clientY; ptr.moved = true;
      if (!lp.on) { lp.on = true; if (lp.x < -900) { lp.x = e.clientX; lp.y = e.clientY; } body.classList.add('cursor-on'); }
      clearTimeout(idleT);
      idleT = setTimeout(function () { lp.on = false; body.classList.remove('cursor-on'); }, 900);
    }, { passive: true });
    glowTick = (function (t, dt) {
      if (lp.x < -900 || !S.settings.cursorGlow) return;
      var k = 1 - Math.exp(-dt * 7), dx = ptr.x - lp.x, dy = ptr.y - lp.y;
      if (Math.abs(dx) < 0.3 && Math.abs(dy) < 0.3) return;
      lp.x += dx * k; lp.y += dy * k;
      light.style.setProperty('--cx', lp.x.toFixed(1) + 'px'); light.style.setProperty('--cy', lp.y.toFixed(1) + 'px');
    });
    doc.addEventListener('pointerleave', function () { body.classList.remove('cursor-on'); });
    doc.documentElement.addEventListener('mouseleave', function () { body.classList.remove('cursor-on'); });
    $('#view').addEventListener('scroll', function () { ptr.moved = true; }, { passive: true });

    var rt;
    window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(function () {
        updateDock(); $$('.seg').forEach(function (s) { if (s.__place) s.__place(true); });
        resizeQ.forEach(function (f) { try { f(); } catch (e) { } });
        applyChrome(); ptr.moved = true;
      }, 120);
    });

    doc.addEventListener('keydown', function (e) {
      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') { if (e.key === 'Escape') e.target.blur(); return; }
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); applyNow(); return; }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      var i = idx(S.sec);
      if (/^[1-8]$/.test(e.key)) go(SECTIONS[+e.key - 1].id);
      else if (e.key === 'ArrowRight') go(SECTIONS[(i + 1) % SECTIONS.length].id);
      else if (e.key === 'ArrowLeft') go(SECTIONS[(i + SECTIONS.length - 1) % SECTIONS.length].id);
      else if (e.key === ' ') { e.preventDefault(); togglePlay(); }
      else if (e.key === '/') { var s = $('.search input'); if (s) { e.preventDefault(); s.focus(); } }
    });
    refreshInfo();
    setInterval(function () { if (!doc.hidden) refreshInfo(); }, 1500);
    requestAnimationFrame(frame);
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();
})();
