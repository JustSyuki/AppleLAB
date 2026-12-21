/* =====================================================================
   AppleLAB 1.0 — moteur After Effects (ExtendScript)

   Tout est posé avec des éléments 100 % natifs (aucun plug-in tiers) :
   images clés + vitesses/influences, animateurs de texte avec
   sélecteur d'expression, effets natifs, calques de forme et
   expressions. Les effets sont adressés par matchName et index pour
   fonctionner quelle que soit la langue d'After Effects.
   Chaque action est une seule étape d'annulation (Cmd/Ctrl + Z).
   ===================================================================== */

var ALAB = (function () {

  /* ---------------- utilitaires ---------------- */
  function q(s) { return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\n') + '"'; }
  function ser(v) {
    if (v === null || v === undefined) return 'null';
    if (typeof v === 'number') return isFinite(v) ? String(v) : 'null';
    if (typeof v === 'boolean') return String(v);
    if (typeof v === 'string') return q(v);
    if (v instanceof Array) { var a = []; for (var i = 0; i < v.length; i++) a.push(ser(v[i])); return '[' + a.join(',') + ']'; }
    var o = []; for (var k in v) if (v.hasOwnProperty(k)) o.push(q(k) + ':' + ser(v[k])); return '{' + o.join(',') + '}';
  }
  function done(o) { if (!o) o = {}; o.ok = true; return ser(o); }
  function fail(m) { return ser({ ok: false, error: String(m) }); }
  function comp() { var c = app.project && app.project.activeItem; return (c && c instanceof CompItem) ? c : null; }

  /* une action = un groupe d'annulation */
  function undo(name, fn) {
    var c = comp();
    if (!c) return fail('Ouvre une composition dans After Effects.');
    app.beginUndoGroup('AppleLAB · ' + name);
    var out;
    try { out = fn(c); }
    catch (e) { app.endUndoGroup(); return fail(e.toString() + (e.line ? ' (ligne ' + e.line + ')' : '')); }
    app.endUndoGroup();
    if (out && out.error) return fail(out.error);
    return done(out);
  }

  function fx(l, match, name) {
    /* remplace un effet AppleLAB de même nom : ré-appliquer un style ne l'empile pas */
    if (name) { var old = findFx(l, name); if (old) { try { old.remove(); } catch (e) { } } }
    var e = l.property('ADBE Effect Parade').addProperty(match); if (name) e.name = name; return e;
  }
  function findFx(l, name) {
    var p = l.property('ADBE Effect Parade');
    for (var i = 1; i <= p.numProperties; i++) if (p.property(i).name === name) return p.property(i);
    return null;
  }
  function setP(e, idx, v) { try { e.property(idx).setValue(v); return true; } catch (x) { return false; } }
  function exP(e, idx, x) { try { e.property(idx).expression = x; } catch (z) { } }
  /* règle une propriété en fraction de sa plage (0–100 % ou 0–255 selon l'effet) */
  function setFrac(p, f) { try { var mx = p.hasMax ? p.maxValue : 100; p.setValue(f * mx); } catch (e) { } }
  function rgba(c) { return [c[0], c[1], c[2], 1]; }
  function isText(l) { return l instanceof TextLayer; }
  function isShape(l) { return l instanceof ShapeLayer; }

  /* ================================================================
     INFO
     ================================================================ */
  function info() {
    var c = comp();
    if (!c) return done({ comp: null });
    var L = c.selectedLayers, ls = [], keys = 0, props = 0;
    for (var i = 0; i < L.length; i++) {
      var l = L[i];
      ls.push({ name: l.name, type: isText(l) ? 'text' : isShape(l) ? 'shape' : (l instanceof CameraLayer ? 'camera' : (l instanceof LightLayer ? 'light' : 'av')) });
      var sp = l.selectedProperties;
      for (var j = 0; j < sp.length; j++) {
        if (sp[j].propertyType === PropertyType.PROPERTY) { props++; try { keys += sp[j].selectedKeys.length; } catch (e) { } }
      }
    }
    return done({ comp: { name: c.name, w: c.width, h: c.height, fps: c.frameRate, dur: c.duration, time: c.time }, layers: ls, keys: keys, props: props });
  }

  /* ================================================================
     EASING — conversion cubic-bezier → vitesse / influence AE
     ================================================================ */
  function dimsOf(p) { try { return p.keyInTemporalEase(1).length; } catch (e) { return 1; } }
  function delta(p, k1, k2, d, n) {
    var a = p.keyValue(k1), b = p.keyValue(k2);
    if (typeof a === 'number') return b - a;
    if (a instanceof Array) {
      if (n === 1) { var s = 0; for (var i = 0; i < a.length; i++) s += (b[i] - a[i]) * (b[i] - a[i]); return Math.sqrt(s); }
      return b[d] - a[d];
    }
    return 0;
  }
  /* side : 'out' (clé k1), 'in' (clé k2) ou 'both' */
  function segEase(p, k1, k2, b, side) {
    var dt = p.keyTime(k2) - p.keyTime(k1);
    if (dt <= 0) return;
    var n = dimsOf(p), vec = !(typeof p.keyValue(k1) === 'number');
    var x1 = Math.min(Math.max(b[0], 0.001), 1), x2 = Math.min(Math.max(b[2], 0), 0.999);
    var no = [], ni = [];
    for (var d = 0; d < n; d++) {
      var v = delta(p, k1, k2, d, n) / dt;
      var so = b[1] / x1 * v, si = (1 - b[3]) / (1 - x2) * v;
      if (n === 1 && vec) { so = Math.max(0, so); si = Math.max(0, si); } // propriétés spatiales : vitesse ≥ 0
      no.push(new KeyframeEase(so, Math.max(0.1, Math.min(100, x1 * 100))));
      ni.push(new KeyframeEase(si, Math.max(0.1, Math.min(100, (1 - x2) * 100))));
    }
    if (side !== 'in') {
      try { p.setTemporalContinuousAtKey(k1, false); p.setTemporalAutoBezierAtKey(k1, false); } catch (e) { }
      p.setInterpolationTypeAtKey(k1, p.keyInInterpolationType(k1), KeyframeInterpolationType.BEZIER);
      p.setTemporalEaseAtKey(k1, p.keyInTemporalEase(k1), no);
    }
    if (side !== 'out') {
      try { p.setTemporalContinuousAtKey(k2, false); p.setTemporalAutoBezierAtKey(k2, false); } catch (e) { }
      p.setInterpolationTypeAtKey(k2, KeyframeInterpolationType.BEZIER, p.keyOutInterpolationType(k2));
      p.setTemporalEaseAtKey(k2, ni, p.keyOutTemporalEase(k2));
    }
  }
  function animProps(group, out) {
    for (var i = 1; i <= group.numProperties; i++) {
      var p = group.property(i);
      if (p.propertyType === PropertyType.PROPERTY) { if (p.numKeys > 1) out.push(p); }
      else animProps(p, out);
    }
  }
  /* propriétés ciblées : sélection, sinon toutes les propriétés animées du calque
     (transformation, effets, masques, texte, formes) */
  function targets(c) {
    var L = c.selectedLayers, out = [];
    for (var i = 0; i < L.length; i++) {
      var sp = L[i].selectedProperties, got = false;
      for (var j = 0; j < sp.length; j++) {
        var p = sp[j];
        if (p.propertyType === PropertyType.PROPERTY && p.numKeys > 1) { out.push(p); got = true; }
      }
      if (!got) {
        var groups = ['ADBE Transform Group', 'ADBE Effect Parade', 'ADBE Mask Parade', 'ADBE Text Properties', 'ADBE Root Vectors Group'];
        for (var g = 0; g < groups.length; g++) {
          try { var grp = L[i].property(groups[g]); if (grp) animProps(grp, out); } catch (e) { }
        }
      }
    }
    return out;
  }

  function applyEase(o) {
    return undo('Easing', function (c) {
      var P = targets(c), nk = 0;
      if (!P.length) return { error: 'Sélectionne des images clés (ou un calque animé).' };
      for (var i = 0; i < P.length; i++) {
        var p = P[i];
        if (o.expr) { if (p.canSetExpression) { p.expression = o.expr; nk += p.numKeys; } continue; }
        var ks = p.selectedKeys, all = [];
        if (!ks || !ks.length) { for (var k = 1; k <= p.numKeys; k++) all.push(k); ks = all; }
        for (var s = 0; s < ks.length; s++) {
          var key = ks[s];
          try {
     if (o.linear) {
       var LIN = KeyframeInterpolationType.LINEAR;
       var inT = o.mode !== 'out' ? LIN : p.keyInInterpolationType(key);
       var outT = o.mode !== 'in' ? LIN : p.keyOutInterpolationType(key);
       p.setInterpolationTypeAtKey(key, inT, outT);
     } else {
       if (o.mode !== 'in' && key < p.numKeys) segEase(p, key, key + 1, o.b, 'out');
       if (o.mode !== 'out' && key > 1) segEase(p, key - 1, key, o.b, 'in');
     }
     nk++;
          } catch (e) { }
        }
      }
      return { keys: nk, props: P.length };
    });
  }

  /* lit la courbe du premier segment sélectionné → cubic-bezier */
  function readEase() {
    var c = comp();
    if (!c) return fail('Ouvre une composition.');
    var P = targets(c);
    for (var i = 0; i < P.length; i++) {
      var p = P[i], ks = p.selectedKeys, k = (ks && ks.length) ? ks[0] : 1;
      if (k >= p.numKeys) k = p.numKeys - 1;
      if (k < 1) continue;
      try {
        var dt = p.keyTime(k + 1) - p.keyTime(k), dv = delta(p, k, k + 1, 0, dimsOf(p));
        if (!dv || !dt) continue;
        if (p.keyOutInterpolationType(k) === KeyframeInterpolationType.LINEAR && p.keyInInterpolationType(k + 1) === KeyframeInterpolationType.LINEAR)
          return done({ b: [0, 0, 1, 1], prop: p.name });
        var v = dv / dt, eo = p.keyOutTemporalEase(k)[0], ei = p.keyInTemporalEase(k + 1)[0];
        var x1 = eo.influence / 100, y1 = eo.speed / v * x1, x2 = 1 - ei.influence / 100, y2 = 1 - ei.speed / v * (1 - x2);
        return done({ b: [x1, y1, x2, y2], prop: p.name });
      } catch (e) { }
    }
    return fail('Sélectionne deux images clés consécutives.');
  }

  /* ================================================================
     TEXTE — animateur + sélecteur d'expression (timing exact)
     ================================================================ */
  function addAnimator(l, part, fs) {
    var a = l.property('ADBE Text Properties').property('ADBE Text Animators').addProperty('ADBE Text Animator');
    a.name = part.name;
    var ai = a.propertyIndex;
    function A() { return l.property('ADBE Text Properties').property('ADBE Text Animators').property(ai); }
    function add(m, v) {
      var p = A().property('ADBE Text Animator Properties').addProperty(m);
      try { p.setValue(v); } catch (e) { try { p.setValue(v.slice(0, 2)); } catch (e2) { } }
    }
    var pr = part.props;
    if (pr.pos) add('ADBE Text Position 3D', [pr.pos[0] * fs, pr.pos[1] * fs, 0]);
    if (pr.scale != null) add('ADBE Text Scale 3D', [pr.scale, pr.scale, 100]);
    if (pr.rot) add('ADBE Text Rotation', pr.rot);
    if (pr.rotX) add('ADBE Text Rotation X', pr.rotX);
    if (pr.skew) add('ADBE Text Skew', pr.skew);
    if (pr.opacity != null) add('ADBE Text Opacity', pr.opacity);
    if (pr.tracking) add('ADBE Text Tracking Amount', pr.tracking);
    if (pr.blur) add('ADBE Text Blur', [pr.blur * fs, pr.blur * fs]);
    A().property('ADBE Text Selectors').addProperty('ADBE Text Expressible Selector');
    var sel = A().property('ADBE Text Selectors').property(1);
    /* Based On : 2 caractères hors espaces · 3 mots · 4 lignes */
    try { sel.property('ADBE Text Range Type2').setValue(part.unit === 'words' ? 3 : part.unit === 'lines' ? 4 : 2); } catch (e) { }
    sel.property('ADBE Text Expressible Amount').expression = part.expr;
  }

  function applyText(o) {
    return undo('Texte', function (c) {
      var L = c.selectedLayers, n = 0;
      for (var i = 0; i < L.length; i++) {
        var l = L[i];
 if (!isText(l)) continue;
 var tp = l.property('ADBE Text Properties'), fs = 72;
 try { fs = tp.property('ADBE Text Document').value.fontSize; } catch (e) { }
        /* un seul jeu d'animateurs AppleLAB par calque : ré-appliquer remplace le précédent */
        try {
          var oldA = tp.property('ADBE Text Animators');
          for (var oi = oldA.numProperties; oi >= 1; oi--) if (String(oldA.property(oi).name).indexOf('AppleLAB') === 0) oldA.property(oi).remove();
        } catch (e) { }
        if (o.threeD) { try { l.threeDPerChar = true; } catch (e) { } }
        try {
   var mo = tp.property('ADBE Text More Options');
          mo.property('ADBE Text Anchor Point Option').setValue(o.anchor || 1);
          mo.property('ADBE Text Anchor Point Align').setValue([0, -50]);
 } catch (e) { }
        var shift = (o.seq || 0) * i * c.frameDuration;
        for (var s = 0; s < o.parts.length; s++) {
   var part = o.parts[s];
   var t0 = part.at === 'layer' ? (part.out ? l.outPoint : l.inPoint) : c.time;
          addAnimator(l, { name: part.name, unit: part.unit, props: part.props, expr: part.expr.replace('__T0__', String(t0 + (part.out ? -shift : shift))) }, fs);
 }
        n++;
      }
      if (!n) return { error: 'Sélectionne au moins un calque texte.' };
      return { layers: n };
    });
  }

  /* ================================================================
     TRANSITIONS — images clés natives + easing
     ================================================================ */
  var DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  var WIPE = { up: 0, down: 180, left: 90, right: 270 };
  function mirror(b) { return [1 - b[2], 1 - b[3], 1 - b[0], 1 - b[1]]; }
  function keyPair(p, tA, vA, tB, vB, b) {
    p.setValueAtTime(tA, vA); p.setValueAtTime(tB, vB);
    var kA = p.nearestKeyIndex(tA), kB = p.nearestKeyIndex(tB);
    if (kB === kA + 1) { try { segEase(p, kA, kB, b, 'both'); } catch (e) { } }
  }
  function addV(a, d) { var r = []; for (var i = 0; i < a.length; i++) r.push(a[i] + (d[i] || 0)); return r; }
  function mulV(a, k) { var r = []; for (var i = 0; i < a.length; i++) r.push(a[i] * k); return r; }

  function applyTransition(o) {
    return undo('Transition', function (c) {
      var L = c.selectedLayers;
      if (!L.length) return { error: 'Sélectionne au moins un calque.' };
      var H = c.height, d = DIRS[o.dir] || DIRS.up, tr = o.tracks, fd = c.frameDuration;
      for (var i = 0; i < L.length; i++) {
 var l = L[i], T = l.transform, phases = [];
        if (o.mode !== 'out') phases.push('in');
        if (o.mode !== 'in') phases.push('out');
 for (var f = 0; f < phases.length; f++) {
          var IN = phases[f] === 'in', shift = (o.seq || 0) * i * fd, tOff, tRest;
          if (IN) { tOff = (o.at === 'time' ? c.time : l.inPoint) + shift; tRest = tOff + o.dur; }
          else if (o.at === 'time') { tRest = c.time + shift; tOff = tRest + o.dur; }
   else { tOff = l.outPoint - fd - shift; tRest = tOff - o.dur; }
          var bz = IN ? o.b : mirror(o.b);
   var K = function (p, rest, off) { if (IN) keyPair(p, tOff, off, tRest, rest, bz); else keyPair(p, tRest, rest, tOff, off, bz); };
   var sg = IN ? -1 : 1;

   if (tr.opacity != null) { var op = T.opacity, ro = op.valueAtTime(tRest, true); K(op, ro, ro * tr.opacity / 100); }
   if (tr.pos) {
     var ox = d[0] * tr.pos * H * sg, oy = d[1] * tr.pos * H * sg;
     if (T.position.dimensionsSeparated) {
       if (ox) { var X = T.xPosition, rx = X.valueAtTime(tRest, true); K(X, rx, rx + ox); }
       if (oy) { var Y = T.yPosition, ry = Y.valueAtTime(tRest, true); K(Y, ry, ry + oy); }
            } else { var P = T.position, rp = P.valueAtTime(tRest, true); K(P, rp, addV(rp, [ox, oy, 0])); }
   }
   if (tr.scale != null) { var S = T.scale, rs = S.valueAtTime(tRest, true); K(S, rs, mulV(rs, tr.scale / 100)); }
          if (tr.rot) { var R = T.rotation, rr = R.valueAtTime(tRest, true); K(R, rr, rr + tr.rot * (IN ? 1 : -1)); }
          if (tr.rotY) {
     if (!l.threeDLayer) { try { l.threeDLayer = true; } catch (e) { } }
     var RY = l.transform.yRotation, ry2 = RY.valueAtTime(tRest, true); K(RY, ry2, ry2 + tr.rotY * (IN ? 1 : -1));
          }
   if (tr.blur) {
     var gb = findFx(l, 'AL Blur') || fx(l, 'ADBE Gaussian Blur 2', 'AL Blur'); setP(gb, 3, 1);
     var bp = gb.property(1), rb = bp.valueAtTime(tRest, true); K(bp, rb, rb + tr.blur * H);
   }
   if (tr.wipe != null) {
     var nm = IN ? 'AL Wipe In' : 'AL Wipe Out';
     var lw = findFx(l, nm) || fx(l, 'ADBE Linear Wipe', nm);
     setP(lw, 2, (WIPE[o.dir] + (IN ? 0 : 180)) % 360); setP(lw, 3, tr.wipe * H);
     K(lw.property(1), 0, 100);
          }
        }
      }
      return { layers: L.length };
    });
  }

  /* ================================================================
     LIQUID GLASS — rig natif piloté par un nul de contrôle
     ================================================================ */
  var RR = 'var L=P[0]-w/2,R=P[0]+w/2,T=P[1]-h/2,B=P[1]+h/2,t=r*0.5523;' +
    'createPath([[L+r,T],[R-r,T],[R,T+r],[R,B-r],[R-r,B],[L+r,B],[L,B-r],[L,T+r]],' +
    '[[-t,0],[0,0],[0,-t],[0,0],[t,0],[0,0],[0,t],[0,0]],' +
    '[[0,0],[t,0],[0,0],[0,t],[0,0],[-t,0],[0,0],[0,-t]],true);';
  var GLASS_SLIDERS = [['Width', 'w'], ['Height', 'h'], ['Roundness', 'round'], ['Frost', 'frost'], ['Refraction', 'refr'], ['Tint', 'tint'], ['Edge Light', 'edge'], ['Shadow', 'shadow']];

  function glassValues(o, H) {
    return { w: o.w * H, h: o.h * H, round: o.round, frost: o.frost, refr: o.refr, tint: o.tint, edge: o.edge, shadow: o.shadow };
  }
  function shapeRect(c, name, pre) {
    var s = c.layers.addShape(); s.name = name;
    var g = s.property('ADBE Root Vectors Group').addProperty('ADBE Vector Group'); g.name = 'Glass';
    g.property('ADBE Vectors Group').addProperty('ADBE Vector Shape - Rect');
    var rect = s.property('ADBE Root Vectors Group').property(1).property('ADBE Vectors Group').property(1);
    rect.property('ADBE Vector Rect Size').expression = pre + '[w,h];';
    rect.property('ADBE Vector Rect Roundness').expression = pre + 'r;';
    s.transform.position.expression = pre + '[P[0],P[1]];';
    return s;
  }
  function vecs(s) { return s.property('ADBE Root Vectors Group').property(1).property('ADBE Vectors Group'); }

  function createGlass(o) {
    return undo('Liquid Glass', function (c) {
      var H = c.height, W = c.width, base = 'AppleLAB Glass', name = base, k = 2;
      while (c.layers.byName(name)) name = base + ' ' + (k++);
      var v = glassValues(o, H), center = [W / 2, H / 2], ref = null;

      if (o.wrap && c.selectedLayers.length) {
        ref = c.selectedLayers[0];
 try {
   var r = ref.sourceRectAtTime(c.time, false), T = ref.transform;
   var pos = T.position.value, ap = T.anchorPoint.value, sc = T.scale.value, pad = 0.05 * H;
          center = [pos[0] + (r.left + r.width / 2 - ap[0]) * sc[0] / 100, pos[1] + (r.top + r.height / 2 - ap[1]) * sc[1] / 100];
   v.w = r.width * sc[0] / 100 + pad * 2; v.h = r.height * sc[1] / 100 + pad * 1.4;
        } catch (e) { ref = null; }
      }

      var pre = 'var C=thisComp.layer(' + q(name) + ');function c(n){return C.effect(n)(1).value;}' +
        'var P=C.toComp(C.anchorPoint),w=c("Width"),h=c("Height"),r=Math.min(w,h)/2*Math.min(Math.max(c("Roundness"),0),100)/100;';

      /* 0 · contrôles d'abord : les expressions les trouvent dès leur création */
      var ctl = c.layers.addNull(c.duration); ctl.name = name;
      for (var s = 0; s < GLASS_SLIDERS.length; s++) {
        var e = fx(ctl, 'ADBE Slider Control', GLASS_SLIDERS[s][0]); e.property(1).setValue(v[GLASS_SLIDERS[s][1]]);
      }
      var cc = fx(ctl, 'ADBE Color Control', 'Tint Color'); cc.property(1).setValue(rgba(o.color || [1, 1, 1]));
      ctl.transform.position.setValue(center);

      /* 1 · ombre */
      var sh = shapeRect(c, name + ' · Shadow', pre);
      vecs(sh).addProperty('ADBE Vector Graphic - Fill');
      vecs(sh).property(2).property('ADBE Vector Fill Color').setValue([0, 0, 0, 1]);
      sh.transform.position.expression = pre + '[P[0],P[1]+h*0.05*c("Shadow")/100+2];';
      sh.transform.opacity.expression = pre + 'Math.min(100,c("Shadow")*0.9);';
      var sb = fx(sh, 'ADBE Gaussian Blur 2', 'AL Shadow Blur');
      exP(sb, 1, pre + 'c("Shadow")/100*Math.min(w,h)*0.35+2;');

      /* 2 · corps : calque d'effets masqué (réfraction + givre) */
      var body = c.layers.addSolid([1, 1, 1], name + ' · Body', W, H, c.pixelAspect, c.duration);
      body.adjustmentLayer = true;
      var m = body.property('ADBE Mask Parade').addProperty('ADBE Mask Atom');
      m.property('ADBE Mask Shape').expression = pre + RR;
      m.property('ADBE Mask Feather').setValue([1, 1]);
      var bg = fx(body, 'ADBE Bulge', 'AL Refraction');
      exP(bg, 1, pre + 'w/2;'); exP(bg, 2, pre + 'h/2;'); exP(bg, 3, pre + '[P[0],P[1]];');
      exP(bg, 4, pre + 'c("Refraction")/100*1.2;');
      var gb = fx(body, 'ADBE Gaussian Blur 2', 'AL Frost');
      exP(gb, 1, pre + 'c("Frost")/100*Math.min(w,h)*0.12;'); setP(gb, 3, 1);
      var bc = fx(body, 'ADBE Brightness & Contrast 2', 'AL Lift');
      exP(bc, 1, pre + 'c("Frost")*0.08;');

      /* 3 · teinte */
      var ti = shapeRect(c, name + ' · Tint', pre);
      vecs(ti).addProperty('ADBE Vector Graphic - Fill');
      vecs(ti).property(2).property('ADBE Vector Fill Color').expression = 'thisComp.layer(' + q(name) + ').effect("Tint Color")(1);';
      ti.transform.opacity.expression = pre + 'c("Tint");';

      /* 4 · reflets : dégradé + liseré lumineux en Écran */
      var se = shapeRect(c, name + ' · Sheen', pre);
      se.blendingMode = BlendingMode.SCREEN;
      vecs(se).addProperty('ADBE Vector Graphic - G-Fill');
      vecs(se).addProperty('ADBE Vector Graphic - Stroke');
      var gf = vecs(se).property(2), st = vecs(se).property(3);
      try { gf.property('ADBE Vector Grad Start Pt').expression = pre + '[-w/2,-h/2];'; gf.property('ADBE Vector Grad End Pt').expression = pre + '[w*0.1,h*0.4];'; } catch (e) { }
      gf.property('ADBE Vector Fill Opacity').expression = pre + 'c("Edge Light")*0.45;';
      st.property('ADBE Vector Stroke Color').setValue([1, 1, 1, 1]);
      st.property('ADBE Vector Stroke Width').expression = pre + 'Math.max(1,Math.min(w,h)*0.012);';
      st.property('ADBE Vector Stroke Opacity').expression = pre + 'c("Edge Light");';

      var all = [sh, body, ti, se, ctl];
      for (var a = 0; a < all.length; a++) { all[a].label = 14; all[a].comment = 'AppleLAB'; }
      /* ordre : contrôles › reflets › teinte › corps › ombre (sous le calque enveloppé si besoin) */
      if (ref) { se.moveAfter(ref); ti.moveAfter(se); body.moveAfter(ti); sh.moveAfter(body); ctl.moveBefore(ref); }
      else ctl.moveBefore(se);
      ctl.selected = true;
      return { name: name };
    });
  }

  /* met à jour le verre sélectionné (nul « AppleLAB Glass ») */
  function updateGlass(o) {
    return undo('Liquid Glass', function (c) {
      var L = c.selectedLayers, n = 0, H = c.height;
      for (var i = 0; i < L.length; i++) {
        var l = L[i];
        if (l.name.indexOf('AppleLAB Glass') !== 0 || !findFx(l, 'Frost')) continue;
 var v = glassValues(o, H);
        for (var s = 0; s < GLASS_SLIDERS.length; s++) {
          if (o.wrap && (GLASS_SLIDERS[s][1] === 'w' || GLASS_SLIDERS[s][1] === 'h')) continue; // verre enveloppé : garde la taille du calque
          setP(findFx(l, GLASS_SLIDERS[s][0]), 1, v[GLASS_SLIDERS[s][1]]);
        }
        var cc = findFx(l, 'Tint Color'); if (cc) setP(cc, 1, rgba(o.color || [1, 1, 1]));
        n++;
      }
      if (!n) return { error: 'Sélectionne le nul « AppleLAB Glass » à mettre à jour.' };
      return { layers: n };
    });
  }

  /* ================================================================
     STYLES — effets natifs
     ================================================================ */
  function shadow(l, name, col, op, dir, dist, soft) {
    var e = fx(l, 'ADBE Drop Shadow', name);
    setP(e, 1, rgba(col)); setFrac(e.property(2), op); setP(e, 3, dir); setP(e, 4, dist); setP(e, 5, soft);
    return e;
  }
  function ramp(l, c, name, a, b, vertical) {
    var r; try { r = l.sourceRectAtTime(c.time, false); } catch (e) { r = { left: 0, top: 0, width: c.width, height: c.height }; }
    var e = fx(l, 'ADBE Ramp', name);
    setP(e, 1, [r.left, r.top]); setP(e, 2, rgba(a));
    setP(e, 3, vertical ? [r.left, r.top + r.height] : [r.left + r.width, r.top + r.height]); setP(e, 4, rgba(b));
    var m = fx(l, 'ADBE Set Matte3', name + ' Matte'); setP(m, 1, l.index);
    return e;
  }
  function applyStyle(o) {
    return undo('Style', function (c) {
      var L = c.selectedLayers;
      if (!L.length) return { error: 'Sélectionne au moins un calque.' };
      var s = c.height / 1080, k = o.k, A = o.a, B = o.b, n = 0;
      for (var i = 0; i < L.length; i++) {
        var l = L[i];
 switch (o.id) {
   case 'soft-shadow': shadow(l, 'AL Soft Shadow', [0, 0, 0], 0.2 + 0.5 * k, 180, 12 * s, 45 * s); break;
   case 'floating':
     shadow(l, 'AL Contact', [0, 0, 0], 0.35, 180, 2 * s, 6 * s);
     shadow(l, 'AL Float', [0, 0, 0], 0.15 + 0.4 * k, 180, 30 * s, 80 * s); break;
          case 'glow':
     shadow(l, 'AL Glow Core', A, 0.9, 0, 0, 8 * s);
     shadow(l, 'AL Glow', A, 0.9, 0, 0, (20 + 80 * k) * s); break;
          case 'neon':
     shadow(l, 'AL Neon 1', A, 1, 0, 0, 8 * s);
     shadow(l, 'AL Neon 2', A, 0.9, 0, 0, 35 * s);
            shadow(l, 'AL Neon 3', B, 0.7, 0, 0, (60 + 80 * k) * s); break;
          case 'gradient': ramp(l, c, 'AL Gradient', A, B, false); break;
   case 'duotone': var t = fx(l, 'ADBE Tint', 'AL Duotone'); setP(t, 1, rgba(A)); setP(t, 2, rgba(B)); setFrac(t.property(3), 1); break;
   case 'outline':
     if (isText(l)) {
       var sp = l.property('ADBE Text Properties').property('ADBE Text Document'), td = sp.value;
       td.applyStroke = true; td.strokeColor = [A[0], A[1], A[2]]; td.strokeWidth = 1 + 8 * k; td.applyFill = false;
       sp.setValue(td);
     } else if (isShape(l)) {
       var root = l.property('ADBE Root Vectors Group');
       for (var ri = root.numProperties; ri >= 1; ri--) if (root.property(ri).name === 'AL Outline') root.property(ri).remove();
       root.addProperty('ADBE Vector Graphic - Stroke');
       var stk = root.property(root.numProperties); stk.name = 'AL Outline';
       stk.property('ADBE Vector Stroke Color').setValue(rgba(A)); stk.property('ADBE Vector Stroke Width').setValue((2 + 10 * k) * s);
     } else continue;
            break;
   case 'bevel':
     var bv = fx(l, 'ADBE Bevel Alpha', 'AL Bevel'); setP(bv, 1, (2 + 10 * k) * s); setP(bv, 2, -60); setFrac(bv.property(4), 0.4 + 0.5 * k); break;
   case 'chrome':
     ramp(l, c, 'AL Chrome', [1, 1, 1], [0.38, 0.4, 0.45], true);
     var cb = fx(l, 'ADBE Bevel Alpha', 'AL Chrome Bevel'); setP(cb, 1, (3 + 6 * k) * s); setFrac(cb.property(4), 0.8);
     shadow(l, 'AL Chrome Shadow', [0, 0, 0], 0.4, 180, 6 * s, 14 * s); break;
   case 'grain': var nz = fx(l, 'ADBE Noise', 'AL Grain'); setFrac(nz.property(1), 0.04 + 0.2 * k); setP(nz, 2, 0); break;
   case 'frosted':
     var fb = fx(l, 'ADBE Gaussian Blur 2', 'AL Frost'); setP(fb, 1, (4 + 24 * k) * s); setP(fb, 3, 1);
     var fl = fx(l, 'ADBE Brightness & Contrast 2', 'AL Frost Lift'); setP(fl, 1, 18); break;
          default: return { error: 'Style inconnu.' };
        }
        n++;
      }
      if (!n) return { error: 'Ce style s’applique aux calques texte ou de forme.' };
      return { layers: n };
    });
  }

  /* ================================================================
     SHAKES — expressions pilotées par curseurs (animables)
     ================================================================ */
  function shakeExpr(type, t0, decay, kind) {
    var H = 'var A0=effect("AL Shake Amp")(1),A=A0*thisComp.height/1080,F=effect("AL Shake Freq")(1),R=effect("AL Shake Rot")(1),' +
      'k=' + (decay > 0 ? 'time<' + t0 + '?0:Math.exp(-' + decay + '*(time-' + t0 + '))' : '1') + ',TAU=2*Math.PI;\n';
    var P2 = 'function V(o){if(value.length>2)o.push(0);return add(value,o);}\n';
    if (kind === 'pos') {
      switch (type) {
        case 'jitter': return '// AppleLAB · Shake\n' + H + 'posterizeTime(Math.max(1,F));wiggle(F,A*k);';
 case 'vibrate': return '// AppleLAB · Shake\n' + H + P2 + 'var a=time*F*TAU;V([A*k*Math.sin(a),A*k*0.6*Math.sin(a*1.37+1)]);';
        case 'float': return '// AppleLAB · Shake\n' + H + P2 + 'var a=time*F*TAU;V([A*0.5*Math.sin(a),A*Math.sin(a*0.83+1.3)]);';
        case 'glitch': return '// AppleLAB · Shake\n' + H + P2 + 'posterizeTime(12);seedRandom(Math.floor(time*F),true);var g=random()>0.7;V(g?[random(-A,A)*k,random(-A,A)*0.15*k]:[0,0]);';
 case 'pulse': return 'value;';
        default: return '// AppleLAB · Shake\n' + H + 'wiggle(F,A*k,2,0.5);';
      }
    }
    if (kind === 'rot') {
      switch (type) {
        case 'float': return '// AppleLAB · Shake\n' + H + 'value+R*Math.sin(time*F*TAU*0.7);';
        case 'jitter': return '// AppleLAB · Shake\n' + H + 'posterizeTime(Math.max(1,F));wiggle(F,R*k);';
        case 'vibrate': case 'glitch': case 'pulse': return 'value;';
        default: return '// AppleLAB · Shake\n' + H + 'wiggle(F,R*k,2,0.5);';
      }
    }
    /* échelle (heartbeat) */
    return '// AppleLAB · Shake\n' + H + 'var p=(time*F)%1,b=Math.exp(-Math.pow((p-0.1)/0.04,2))+0.6*Math.exp(-Math.pow((p-0.3)/0.05,2));mul(value,1+A0/100*b*k);';
  }
  function shakeSliders(l, o) {
    var list = [['AL Shake Amp', o.amp], ['AL Shake Freq', o.freq], ['AL Shake Rot', o.rot]];
    for (var i = 0; i < list.length; i++) {
      var e = findFx(l, list[i][0]) || fx(l, 'ADBE Slider Control', list[i][0]);
      e.property(1).setValue(list[i][1]);
    }
  }
  function clearShakeExpr(p) { try { if (p && p.expression && p.expression.indexOf('// AppleLAB · Shake') === 0) p.expression = ''; } catch (e) { } }
  function applyShake(o) {
    return undo('Shake', function (c) {
      var t0 = c.time;
      if (o.target === 'adjust') {
        var aname = 'AppleLAB Shake · ' + o.name;
        /* remplace le calque d'effets du même shake au lieu de l'empiler */
        for (var li = c.numLayers; li >= 1; li--) { var old = c.layer(li); if (old.name === aname && String(old.comment) === 'AppleLAB') old.remove(); }
        var a = c.layers.addSolid([1, 1, 1], aname, c.width, c.height, c.pixelAspect, c.duration);
        a.adjustmentLayer = true; a.label = 14; a.comment = 'AppleLAB';
        if (c.selectedLayers.length) { try { a.moveBefore(c.selectedLayers[0]); } catch (e) { } }
        shakeSliders(a, o);
 var tf = fx(a, 'ADBE Geometry2', 'AL Shake');
        setP(tf, 3, 1); // échelle uniforme
        if (o.type === 'pulse') { exP(tf, 4, shakeExpr('pulse', t0, o.decay, 'scale').replace('mul(value,', '100*(')); }
 else {
          exP(tf, 2, shakeExpr(o.type, t0, o.decay, 'pos'));
          exP(tf, 8, shakeExpr(o.type, t0, o.decay, 'rot'));
   exP(tf, 4, 'var A=effect("AL Shake Amp")(1)*thisComp.height/1080;100+A*2/Math.min(thisComp.width,thisComp.height)*100+effect("AL Shake Rot")(1)*1.5;');
 }
        if (o.mblur) { setP(tf, 10, 0); setP(tf, 11, 180); }
        return { layers: 1 };
      }
      var L = c.selectedLayers;
      if (!L.length) return { error: 'Sélectionne un calque (ou choisis « Calque d’effets »).' };
      for (var i = 0; i < L.length; i++) {
        var l = L[i], T = l.transform;
        shakeSliders(l, o);
        /* le flou de mouvement s'applique à tous les types, y compris pulse */
        if (o.mblur) { try { l.motionBlur = true; c.motionBlur = true; } catch (e) { } }
        /* efface les anciennes expressions de shake pour éviter que deux shakes se cumulent */
        try { clearShakeExpr(T.position); } catch (e) { }
        try { if (T.position.dimensionsSeparated) { clearShakeExpr(T.xPosition); clearShakeExpr(T.yPosition); } } catch (e) { }
        try { clearShakeExpr(T.rotation); clearShakeExpr(T.scale); } catch (e) { }
        if (o.type === 'pulse') { T.scale.expression = shakeExpr('pulse', t0, o.decay, 'scale'); continue; }
        if (T.position.dimensionsSeparated) {
          T.xPosition.expression = '// AppleLAB · Shake\nvar A=effect("AL Shake Amp")(1)*thisComp.height/1080,F=effect("AL Shake Freq")(1);wiggle(F,A,2,0.5);';
          T.yPosition.expression = T.xPosition.expression;
        } else T.position.expression = shakeExpr(o.type, t0, o.decay, 'pos');
        if (o.rot > 0) T.rotation.expression = shakeExpr(o.type, t0, o.decay, 'rot');
      }
      return { layers: L.length };
    });
  }

  /* ================================================================
     EXPRESSIONS
     ================================================================ */
  var TARGET = { position: 'ADBE Position', scale: 'ADBE Scale', rotation: 'ADBE Rotate Z', opacity: 'ADBE Opacity' };
  function applyExpr(o) {
    return undo('Expression', function (c) {
      var L = c.selectedLayers, n = 0;
      if (!L.length) return { error: 'Sélectionne un calque ou une propriété.' };
      for (var i = 0; i < L.length; i++) {
        var l = L[i];
        /* cible « propriété sélectionnée » seulement : sinon on écrit sur la propriété demandée
           (Position, Échelle…), même si une autre propriété est sélectionnée dans la timeline */
        if (o.target === 'any') {
          var sp = l.selectedProperties;
          for (var j = 0; j < sp.length; j++) {
            var p = sp[j];
            if (p.propertyType === PropertyType.PROPERTY && p.canSetExpression) { p.expression = o.code; n++; }
          }
          continue;
        }
        var t = null;
        if (o.target === 'text') { if (isText(l)) t = l.property('ADBE Text Properties').property('ADBE Text Document'); }
        else if (TARGET[o.target]) t = l.property('ADBE Transform Group').property(TARGET[o.target]);
        if (t) { t.expression = o.code; n++; }
      }
      if (!n) return { error: o.target === 'any' ? 'Sélectionne la propriété à animer (ex. Position).' : (o.target === 'text' ? 'Sélectionne un calque texte.' : 'Aucune propriété compatible.') };
      return { props: n };
    });
  }

  /* ================================================================
     NETTOYAGE — retire tout ce qu'AppleLAB a ajouté aux calques
     ================================================================ */
  function clearExpr(g, cnt) {
    for (var i = 1; i <= g.numProperties; i++) {
      var p = g.property(i);
      if (p.propertyType === PropertyType.PROPERTY) {
 try { if (p.expression && p.expression.indexOf('// AppleLAB') === 0) { p.expression = ''; cnt.n++; } } catch (e) { }
      } else clearExpr(p, cnt);
    }
  }
  function removeAll() {
    return undo('Nettoyer', function (c) {
      var L = c.selectedLayers, cnt = { n: 0 };
      if (!L.length) return { error: 'Sélectionne les calques à nettoyer.' };
      for (var i = 0; i < L.length; i++) {
 var l = L[i], par = l.property('ADBE Effect Parade');
 for (var e = par.numProperties; e >= 1; e--) if (par.property(e).name.indexOf('AL ') === 0) { par.property(e).remove(); cnt.n++; }
 if (isText(l)) {
   var an = l.property('ADBE Text Properties').property('ADBE Text Animators');
          for (var a = an.numProperties; a >= 1; a--) if (an.property(a).name.indexOf('AppleLAB') === 0) { an.property(a).remove(); cnt.n++; }
   try { clearExpr(l.property('ADBE Text Properties'), cnt); } catch (x) { }
 }
        clearExpr(l.property('ADBE Transform Group'), cnt);
        try { clearExpr(l.property('ADBE Mask Parade'), cnt); } catch (x) { }
        try { clearExpr(l.property('ADBE Root Vectors Group'), cnt); } catch (x) { }
        for (var e2 = 1; e2 <= par.numProperties; e2++) { try { clearExpr(par.property(e2), cnt); } catch (x) { } }
      }
      return { removed: cnt.n };
    });
  }

  return {
    info: info, applyEase: applyEase, readEase: readEase, applyText: applyText,
    applyTransition: applyTransition, createGlass: createGlass, updateGlass: updateGlass,
    applyStyle: applyStyle, applyShake: applyShake, applyExpr: applyExpr, removeAll: removeAll
  };
})();
