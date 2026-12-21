/* =====================================================================
   AppleLAB — catalogue + moteur mathématique partagé
   Les aperçus du panneau utilisent les mêmes formules que ce qui est
   posé dans After Effects (images clés, expressions).
   ===================================================================== */
(function (W) {
  var AL = W.AL = W.AL || {};
  AL.VERSION = '1.0.0';

  /* ---------------- Moteur de courbes ---------------- */
  var M = AL.Math = {};
  M.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  M.lerp = function (a, b, t) { return a + (b - a) * t; };
  M.bezier = function (x1, y1, x2, y2) {
    var cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    var cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    return function (p) {
      if (p <= 0) return 0; if (p >= 1) return 1;
      var lo = 0, hi = 1, t = p;
      for (var i = 0; i < 22; i++) { var x = ((ax * t + bx) * t + cx) * t; if (x < p) lo = t; else hi = t; t = (lo + hi) / 2; }
      return ((ay * t + by) * t + cy) * t;
    };
  };
  M.spring = function (bounce) {
    var z = 1 - M.clamp(bounce, 0, 0.95) * 0.85, w = z < 1 ? 6.2 / z : 9, wd = w * Math.sqrt(Math.max(1 - z * z, 1e-4));
    return function (u) {
      if (u <= 0) return 0; if (u >= 1) return 1;
      var e = Math.exp(-z * w * u);
      return z < 1 ? 1 - e * (Math.cos(wd * u) + (z * w / wd) * Math.sin(wd * u)) : 1 - e * (1 + w * u);
    };
  };
  M.back = function (k) { var c = k || 1.70158, d = c + 1; return function (p) { return 1 + d * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); }; };
  M.elastic = function () { return function (p) { return p <= 0 ? 0 : p >= 1 ? 1 : Math.pow(2, -10 * p) * Math.sin((p * 10 - 0.75) * 2 * Math.PI / 3) + 1; }; };
  M.bounce = function () {
    return function (x) {
      var n = 7.5625, d = 2.75;
      if (x < 1 / d) return n * x * x;
      if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
      if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
      return n * (x -= 2.625 / d) * x + 0.984375;
    };
  };
  M.step = function () { return function (p) { return p > 0 ? 1 : 0; }; };
  M.fn = function (e) {
    if (!e) return M.bezier(0.16, 1, 0.3, 1);
    switch (e.t) {
      case 'bez': return M.bezier(e.b[0], e.b[1], e.b[2], e.b[3]);
      case 'back': return M.back(e.k);
      case 'elastic': return M.elastic();
      case 'bounce': return M.bounce();
      case 'step': return M.step();
      case 'spring': return M.spring(e.bounce);
    }
    return function (p) { return p; };
  };
  M.noise = function (x, s) { return Math.sin(x + s) * 0.5 + Math.sin(x * 2.3 + s * 1.7) * 0.3 + Math.sin(x * 4.7 + s * 2.9) * 0.2; };
  M.hash = function (n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  /* ---------------- 1 · Easing ---------------- */
  AL.EASINGS = [
    { id: 'apple-standard', name: 'Apple Standard', b: [0.4, 0, 0.2, 1], tag: 'Polyvalent' },
    { id: 'apple-emph', name: 'Emphasized', b: [0.2, 0, 0, 1], tag: 'Keynote' },
    { id: 'hero', name: 'Hero Reveal', b: [0.16, 1, 0.3, 1], tag: 'Signature' },
    { id: 'smooth', name: 'Smooth In‑Out', b: [0.65, 0, 0.35, 1], tag: 'Doux' },
    { id: 'expo', name: 'Expo Out', b: [0.19, 1, 0.22, 1], tag: 'Rapide' },
    { id: 'quint', name: 'Quint In‑Out', b: [0.83, 0, 0.17, 1], tag: 'Dramatique' },
    { id: 'snappy', name: 'Snappy', b: [0.5, 0, 0, 1], tag: 'Nerveux' },
    { id: 'swift', name: 'Swift', b: [0.55, 0, 0.1, 1], tag: 'UI' },
    { id: 'soft', name: 'Soft', b: [0.45, 0, 0.55, 1], tag: 'Calme' },
    { id: 'back', name: 'Back Out', b: [0.34, 1.56, 0.64, 1], tag: 'Dépassement' },
    { id: 'anticipate', name: 'Anticipate', b: [0.36, 0, 0.66, -0.56], tag: 'Élan' },
    { id: 'decel', name: 'Decelerate', b: [0, 0, 0.2, 1], tag: 'Arrivée' },
    { id: 'accel', name: 'Accelerate', b: [0.7, 0, 0.84, 0], tag: 'Départ' },
    { id: 'linear', name: 'Linear', b: [0, 0, 1, 1], tag: 'Constant' },
    { id: 'spring-gentle', name: 'Spring Gentle', spring: 0.18, tag: 'Ressort' },
    { id: 'spring-smooth', name: 'Spring Smooth', spring: 0.32, tag: 'Ressort' },
    { id: 'spring-bouncy', name: 'Spring Bouncy', spring: 0.55, tag: 'Ressort' },
    { id: 'spring-jelly', name: 'Spring Jelly', spring: 0.75, tag: 'Ressort' }
  ];

  /* ---------------- 2 · Texte (pos/blur en em, tracking en 1/1000 em) ---------------- */
  var HERO = { t: 'bez', b: [0.16, 1, 0.3, 1] }, STD = { t: 'bez', b: [0.4, 0, 0.2, 1] }, EXPO = { t: 'bez', b: [0.19, 1, 0.22, 1] }, SMOOTH = { t: 'bez', b: [0.65, 0, 0.35, 1] };
  AL.TEXT = [
    { id: 'fade-up', name: 'Fade Up', tag: 'Apple', unit: 'chars', dur: 0.7, stagger: 0.03, ease: HERO, props: { pos: [0, 0.35], opacity: 0 } },
    { id: 'blur-in', name: 'Blur In', tag: 'Apple', unit: 'chars', dur: 0.8, stagger: 0.025, ease: STD, props: { opacity: 0, blur: 0.15 } },
    { id: 'keynote', name: 'Keynote', tag: 'Signature', unit: 'words', dur: 0.9, stagger: 0.08, ease: HERO, props: { pos: [0, 0.45], opacity: 0, blur: 0.12, scale: 92 } },
    { id: 'word-rise', name: 'Word Rise', tag: 'Mots', unit: 'words', dur: 0.8, stagger: 0.07, ease: EXPO, props: { pos: [0, 0.8], opacity: 0 } },
    { id: 'pop', name: 'Pop In', tag: 'Fun', unit: 'chars', dur: 0.55, stagger: 0.03, ease: { t: 'back', k: 1.9 }, props: { scale: 0, opacity: 0 } },
    { id: 'typewriter', name: 'Typewriter', tag: 'Classique', unit: 'chars', dur: 0.01, stagger: 0.06, ease: { t: 'step' }, props: { opacity: 0 } },
    { id: 'tracking', name: 'Tracking In', tag: 'Cinéma', unit: 'chars', dur: 1.3, stagger: 0, ease: { t: 'bez', b: [0.2, 0, 0, 1] }, props: { tracking: 450, opacity: 0, blur: 0.05 } },
    { id: 'flip', name: 'Flip Up', tag: '3D', unit: 'chars', dur: 0.75, stagger: 0.04, ease: HERO, props: { rotX: -90, opacity: 0, pos: [0, 0.2] } },
    { id: 'slide', name: 'Slide Chars', tag: 'Dynamique', unit: 'chars', dur: 0.6, stagger: 0.025, ease: EXPO, props: { pos: [0.6, 0], opacity: 0 } },
    { id: 'drop', name: 'Drop Bounce', tag: 'Fun', unit: 'chars', dur: 0.9, stagger: 0.04, ease: { t: 'bounce' }, props: { pos: [0, -0.9], opacity: 0 } },
    { id: 'wave', name: 'Wave', tag: 'Doux', unit: 'chars', dur: 0.7, stagger: 0.035, order: 'center', ease: { t: 'back', k: 1.4 }, props: { pos: [0, 0.4], rot: -10, opacity: 0 } },
    { id: 'zoom', name: 'Zoom Out', tag: 'Impact', unit: 'chars', dur: 0.8, stagger: 0.03, order: 'center', ease: EXPO, props: { scale: 260, opacity: 0, blur: 0.1 } },
    { id: 'random', name: 'Random Fade', tag: 'Doux', unit: 'chars', dur: 0.6, stagger: 0.035, order: 'random', ease: SMOOTH, props: { opacity: 0, blur: 0.08 } },
    { id: 'line-rise', name: 'Line Rise', tag: 'Lignes', unit: 'lines', dur: 0.9, stagger: 0.12, ease: HERO, props: { pos: [0, 0.6], opacity: 0 } },
    { id: 'skew', name: 'Skew Slide', tag: 'Dynamique', unit: 'words', dur: 0.7, stagger: 0.06, ease: EXPO, props: { pos: [-0.5, 0], skew: -18, opacity: 0 } },
    { id: 'spin', name: 'Spin In', tag: 'Fun', unit: 'chars', dur: 0.7, stagger: 0.03, ease: { t: 'back', k: 1.6 }, props: { rot: -180, scale: 0, opacity: 0 } },
    { id: 'elastic', name: 'Elastic', tag: 'Ressort', unit: 'chars', dur: 1.1, stagger: 0.04, ease: { t: 'elastic' }, props: { scale: 0 } },
    { id: 'spring-up', name: 'Spring Up', tag: 'Ressort', unit: 'words', dur: 1.0, stagger: 0.07, ease: { t: 'spring', bounce: 0.45 }, props: { pos: [0, 0.7], opacity: 0 } }
  ];

  /* ---------------- 3 · Transitions (pos/blur en fraction de hauteur compo) ---------------- */
  var BACKB = [0.34, 1.56, 0.64, 1];
  AL.TRANSITIONS = [
    { id: 'fade', name: 'Fade', tag: 'Essentiel', b: [0.4, 0, 0.2, 1], tracks: { opacity: 0 } },
    { id: 'apple-rise', name: 'Apple Rise', tag: 'Signature', b: [0.16, 1, 0.3, 1], dir: true, tracks: { opacity: 0, pos: 0.06, blur: 0.012 } },
    { id: 'slide', name: 'Slide', tag: 'Essentiel', b: [0.19, 1, 0.22, 1], dir: true, tracks: { pos: 0.5 } },
    { id: 'slide-fade', name: 'Slide Fade', tag: 'UI', b: [0.2, 0, 0, 1], dir: true, tracks: { pos: 0.12, opacity: 0 } },
    { id: 'pop', name: 'Scale Pop', tag: 'UI', b: BACKB, tracks: { scale: 0, opacity: 0 } },
    { id: 'zoom-in', name: 'Zoom In', tag: 'Impact', b: [0.19, 1, 0.22, 1], tracks: { scale: 140, opacity: 0, blur: 0.02 } },
    { id: 'zoom-out', name: 'Zoom Out', tag: 'Doux', b: [0.16, 1, 0.3, 1], tracks: { scale: 75, opacity: 0, blur: 0.015 } },
    { id: 'blur', name: 'Blur Dissolve', tag: 'Doux', b: [0.65, 0, 0.35, 1], tracks: { opacity: 0, blur: 0.03 } },
    { id: 'whip', name: 'Whip', tag: 'Impact', b: [0.83, 0, 0.17, 1], dir: true, tracks: { pos: 0.9, blur: 0.04 } },
    { id: 'spin-pop', name: 'Spin Pop', tag: 'Fun', b: BACKB, tracks: { rot: -120, scale: 0, opacity: 0 } },
    { id: 'flip', name: 'Flip 3D', tag: '3D', b: [0.16, 1, 0.3, 1], tracks: { rotY: 90, opacity: 0 } },
    { id: 'swing', name: 'Swing', tag: 'Fun', b: BACKB, dir: true, tracks: { rot: 12, pos: 0.08, opacity: 0 } },
    { id: 'wipe', name: 'Wipe Reveal', tag: 'Reveal', b: [0.65, 0, 0.35, 1], dir: true, tracks: { wipe: 0 } },
    { id: 'gradient', name: 'Gradient Reveal', tag: 'Reveal', b: [0.4, 0, 0.2, 1], dir: true, tracks: { wipe: 0.35 } },
    { id: 'clip-rise', name: 'Clip Rise', tag: 'Reveal', b: [0.16, 1, 0.3, 1], dir: true, tracks: { wipe: 0, pos: 0.05 } }
  ];

  /* ---------------- 4 · Liquid Glass (dimensions en fraction de hauteur compo) ---------------- */
  AL.GLASS = [
    { id: 'pill', name: 'Liquid Pill', tag: 'Bouton', w: 0.46, h: 0.13, round: 100, frost: 14, refr: 55, tint: 8, edge: 70, shadow: 25, color: '#ffffff' },
    { id: 'card', name: 'Frosted Card', tag: 'Carte', w: 0.62, h: 0.4, round: 22, frost: 42, refr: 25, tint: 12, edge: 55, shadow: 35, color: '#ffffff' },
    { id: 'notif', name: 'Notification', tag: 'iOS', w: 0.74, h: 0.17, round: 40, frost: 32, refr: 30, tint: 14, edge: 60, shadow: 30, color: '#ffffff' },
    { id: 'dock', name: 'Dock', tag: 'macOS', w: 0.82, h: 0.15, round: 45, frost: 20, refr: 45, tint: 10, edge: 65, shadow: 30, color: '#ffffff' },
    { id: 'lens', name: 'Clear Lens', tag: 'Loupe', w: 0.3, h: 0.3, round: 100, frost: 0, refr: 95, tint: 0, edge: 85, shadow: 20, color: '#ffffff' },
    { id: 'clear', name: 'Clear Glass', tag: 'Pur', w: 0.55, h: 0.32, round: 30, frost: 3, refr: 55, tint: 4, edge: 75, shadow: 18, color: '#ffffff' },
    { id: 'tinted', name: 'Tinted Blue', tag: 'Couleur', w: 0.5, h: 0.2, round: 60, frost: 24, refr: 40, tint: 28, edge: 60, shadow: 25, color: '#2f7bff' },
    { id: 'dark', name: 'Dark Glass', tag: 'Sombre', w: 0.6, h: 0.3, round: 28, frost: 36, refr: 30, tint: 40, edge: 45, shadow: 40, color: '#0b0c10' }
  ];
  AL.GLASS_PARAMS = [
    { k: 'w', l: 'Largeur', min: 0.05, max: 1.5, step: 0.01, fmt: 'pct' },
    { k: 'h', l: 'Hauteur', min: 0.05, max: 1, step: 0.01, fmt: 'pct' },
    { k: 'round', l: 'Arrondi', min: 0, max: 100, step: 1 },
    { k: 'frost', l: 'Givre', min: 0, max: 100, step: 1 },
    { k: 'refr', l: 'Réfraction', min: 0, max: 100, step: 1 },
    { k: 'tint', l: 'Teinte', min: 0, max: 100, step: 1 },
    { k: 'edge', l: 'Reflet de bord', min: 0, max: 100, step: 1 },
    { k: 'shadow', l: 'Ombre', min: 0, max: 100, step: 1 }
  ];

  /* ---------------- 5 · Styles ---------------- */
  AL.STYLES = [
    { id: 'soft-shadow', name: 'Soft Shadow', tag: 'Profondeur' },
    { id: 'floating', name: 'Floating', tag: 'Profondeur' },
    { id: 'glow', name: 'Glow', tag: 'Lumière', colors: 1 },
    { id: 'neon', name: 'Neon', tag: 'Lumière', colors: 2 },
    { id: 'gradient', name: 'Gradient', tag: 'Couleur', colors: 2 },
    { id: 'duotone', name: 'Duotone', tag: 'Couleur', colors: 2 },
    { id: 'outline', name: 'Outline', tag: 'Contour', colors: 1 },
    { id: 'bevel', name: 'Bevel', tag: 'Relief' },
    { id: 'chrome', name: 'Chrome', tag: 'Métal' },
    { id: 'grain', name: 'Grain', tag: 'Texture' },
    { id: 'frosted', name: 'Frosted', tag: 'Glass' }
  ];

  /* ---------------- 6 · Shakes (amplitude px pour 1080 p) ---------------- */
  AL.SHAKES = [
    { id: 'handheld', name: 'Handheld', tag: 'Caméra', type: 'smooth', amp: 7, freq: 1.1, rot: 0.4, decay: 0 },
    { id: 'cinematic', name: 'Cinematic', tag: 'Caméra', type: 'smooth', amp: 14, freq: 2.2, rot: 0.8, decay: 0 },
    { id: 'earthquake', name: 'Earthquake', tag: 'Violent', type: 'smooth', amp: 34, freq: 9, rot: 2, decay: 0 },
    { id: 'impact', name: 'Impact', tag: 'Hit', type: 'smooth', amp: 70, freq: 16, rot: 3, decay: 6 },
    { id: 'jitter', name: 'Jitter', tag: 'Saccadé', type: 'jitter', amp: 9, freq: 12, rot: 0.6, decay: 0 },
    { id: 'vibrate', name: 'Vibrate', tag: 'Téléphone', type: 'vibrate', amp: 5, freq: 24, rot: 0, decay: 0 },
    { id: 'float', name: 'Float', tag: 'Flottant', type: 'float', amp: 16, freq: 0.35, rot: 1.2, decay: 0 },
    { id: 'glitch', name: 'Glitch Shake', tag: 'Tech', type: 'glitch', amp: 45, freq: 8, rot: 0, decay: 0 },
    { id: 'heartbeat', name: 'Heartbeat', tag: 'Pulse', type: 'pulse', amp: 8, freq: 1.2, rot: 0, decay: 0 }
  ];

  /* ---------------- 7 · Expressions ({{param}}) ---------------- */
  var KEYN = 'var n=0;if(numKeys>0){n=nearestKey(time).index;if(key(n).time>time)n--;}\n';
  var VEC = 'function A(a,b){return a instanceof Array?add(a,b):a+b;}function S(a,b){return a instanceof Array?sub(a,b):a-b;}function M(a,k){return a instanceof Array?mul(a,k):a*k;}\n';
  AL.EXPRESSIONS = [
    { id: 'spring', name: 'Spring (Apple)', tag: 'Ressort', target: 'any', desc: 'Remplace l’interpolation entre les clés par un vrai ressort, sans changer le timing.',
      params: [{ k: 'bounce', l: 'Rebond', min: 0, max: 0.95, step: 0.01, v: 0.35 }],
      code: '// AppleLAB · Spring\nvar b={{bounce}},z=1-b*0.85,w=z<1?6.2/z:9,wd=w*Math.sqrt(Math.max(1-z*z,1e-4));\nfunction sp(u){if(u<=0)return 0;if(u>=1)return 1;var e=Math.exp(-z*w*u);return z<1?1-e*(Math.cos(wd*u)+(z*w/wd)*Math.sin(wd*u)):1-e*(1+w*u);}\n' + VEC + KEYN + 'var r=value;\nif(n>=1&&n<numKeys){var a=key(n),c=key(n+1),u=(time-a.time)/(c.time-a.time);r=A(a.value,M(S(c.value,a.value),sp(u)));}\nr;' },
    { id: 'overshoot', name: 'Inertial Bounce', tag: 'Ressort', target: 'any', desc: 'Dépassement élastique après chaque clé, selon la vitesse d’arrivée.',
      params: [{ k: 'amp', l: 'Amplitude', min: 0, max: 0.3, step: 0.005, v: 0.06 }, { k: 'freq', l: 'Fréquence', min: 0.5, max: 6, step: 0.1, v: 2.5 }, { k: 'decay', l: 'Amorti', min: 1, max: 15, step: 0.5, v: 6 }],
      code: '// AppleLAB · Inertial Bounce\nvar amp={{amp}},freq={{freq}},decay={{decay}};\n' + VEC + KEYN + 'var r=value;\nif(n>0){var t=time-key(n).time,v=velocityAtTime(key(n).time-thisComp.frameDuration/10);r=A(value,M(v,amp*Math.sin(freq*t*2*Math.PI)/Math.exp(decay*t)));}\nr;' },
    { id: 'loop', name: 'Loop', tag: 'Boucle', target: 'any', desc: 'Boucle les images clés avant et après.',
      params: [{ k: 'type', l: 'Type', type: 'choice', options: [['cycle', 'Cycle'], ['pingpong', 'Ping‑pong'], ['offset', 'Offset'], ['continue', 'Continue']], v: 'cycle' }],
      code: '// AppleLAB · Loop\nvar ty="{{type}}",r=value;if(numKeys>1){r=time<key(1).time?(ty=="continue"?value:loopIn(ty)):loopOut(ty);}\nr;' },
    { id: 'wiggle', name: 'Smooth Wiggle', tag: 'Organique', target: 'any', desc: 'Wiggle doux à plusieurs octaves.',
      params: [{ k: 'freq', l: 'Fréquence', min: 0.1, max: 10, step: 0.1, v: 1.5 }, { k: 'amp', l: 'Amplitude', min: 0, max: 200, step: 1, v: 25 }],
      code: '// AppleLAB · Smooth Wiggle\nwiggle({{freq}},{{amp}},3,0.5);' },
    { id: 'autofade', name: 'Auto Fade', tag: 'Opacité', target: 'opacity', desc: 'Fondu automatique au début et à la fin du calque.',
      params: [{ k: 'dur', l: 'Durée (images)', min: 1, max: 60, step: 1, v: 12 }],
      code: '// AppleLAB · Auto Fade\nvar d={{dur}}*thisComp.frameDuration;\nMath.min(ease(time,inPoint,inPoint+d,0,1),ease(time,outPoint-d,outPoint,1,0))*value;' },
    { id: 'counter', name: 'Counter', tag: 'Texte', target: 'text', desc: 'Compteur animé (expo out) avec séparateur de milliers.',
      params: [{ k: 'from', l: 'De', min: 0, max: 100000, step: 1, v: 0 }, { k: 'to', l: 'À', min: 0, max: 1000000, step: 1, v: 12500 }, { k: 'dur', l: 'Durée (s)', min: 0.2, max: 10, step: 0.1, v: 2 }, { k: 'dec', l: 'Décimales', min: 0, max: 3, step: 1, v: 0 }, { k: 'prefix', l: 'Préfixe', type: 'text', v: '' }, { k: 'suffix', l: 'Suffixe', type: 'text', v: '' }],
      code: '// AppleLAB · Counter\nvar from={{from}},to={{to}},d={{dur}},dec={{dec}};\nvar u=Math.min(Math.max((time-inPoint)/d,0),1);u=u>=1?1:1-Math.pow(2,-10*u);\nvar s=(from+(to-from)*u).toFixed(dec).split(".");\ns[0]=s[0].replace(/\\B(?=(\\d{3})+(?!\\d))/g," ");\n"{{prefix}}"+s.join(",")+"{{suffix}}";' },
    { id: 'typewriter', name: 'Typewriter Cursor', tag: 'Texte', target: 'text', desc: 'Écrit le texte lettre par lettre avec un curseur qui clignote.',
      params: [{ k: 'cps', l: 'Lettres / s', min: 2, max: 60, step: 1, v: 18 }, { k: 'delay', l: 'Retard (s)', min: 0, max: 5, step: 0.1, v: 0 }],
      code: '// AppleLAB · Typewriter\nvar s=String(value),n=Math.max(0,Math.floor((time-inPoint-{{delay}})*{{cps}}));\nvar c=(n<s.length||Math.floor(time*2)%2==0)?"|":"";\ns.substr(0,n)+c;' },
    { id: 'pendulum', name: 'Pendulum', tag: 'Rotation', target: 'rotation', desc: 'Balancier amorti depuis le début du calque.',
      params: [{ k: 'amp', l: 'Angle', min: 0, max: 90, step: 1, v: 25 }, { k: 'freq', l: 'Fréquence', min: 0.1, max: 5, step: 0.1, v: 1.2 }, { k: 'decay', l: 'Amorti', min: 0, max: 5, step: 0.1, v: 0.8 }],
      code: '// AppleLAB · Pendulum\nvar t=time-inPoint;\nvalue+{{amp}}*Math.sin(t*{{freq}}*2*Math.PI)*Math.exp(-{{decay}}*t);' },
    { id: 'orbit', name: 'Orbit', tag: 'Position', target: 'position', desc: 'Mouvement elliptique autour de la position.',
      params: [{ k: 'r', l: 'Rayon', min: 0, max: 800, step: 1, v: 120 }, { k: 'freq', l: 'Tours / s', min: 0.05, max: 3, step: 0.05, v: 0.3 }, { k: 'ratio', l: 'Ellipse', min: 0, max: 1, step: 0.01, v: 0.6 }],
      code: '// AppleLAB · Orbit\nvar a=time*{{freq}}*2*Math.PI,o=[Math.cos(a)*{{r}},Math.sin(a)*{{r}}*{{ratio}}];\nif(value.length>2)o.push(0);\nadd(value,o);' },
    { id: 'breathe', name: 'Breathe', tag: 'Échelle', target: 'scale', desc: 'Respiration douce de l’échelle, en boucle.',
      params: [{ k: 'amp', l: 'Amplitude %', min: 0, max: 30, step: 0.5, v: 4 }, { k: 'freq', l: 'Fréquence', min: 0.05, max: 3, step: 0.05, v: 0.5 }],
      code: '// AppleLAB · Breathe\nmul(value,1+{{amp}}/100*Math.sin(time*{{freq}}*2*Math.PI));' },
    { id: 'squash', name: 'Squash & Stretch', tag: 'Échelle', target: 'scale', desc: 'Étire le calque selon sa vitesse.',
      params: [{ k: 'amount', l: 'Intensité %', min: 0, max: 60, step: 1, v: 18 }, { k: 'max', l: 'Vitesse max', min: 200, max: 8000, step: 100, v: 2500 }],
      code: '// AppleLAB · Squash & Stretch\nvar v=transform.position.velocity,k=Math.min(length(v)/{{max}},1)*{{amount}}/100;\nvar r=[value[0]*(1+k),value[1]*(1-k*0.5)];if(value.length>2)r.push(value[2]);\nr;' },
    { id: 'autoorient', name: 'Auto Orient', tag: 'Rotation', target: 'rotation', desc: 'Oriente le calque dans le sens du mouvement.',
      params: [{ k: 'offset', l: 'Décalage °', min: -180, max: 180, step: 1, v: 0 }],
      code: '// AppleLAB · Auto Orient\nvar v=transform.position.velocity;\nlength(v)>1?radiansToDegrees(Math.atan2(v[1],v[0]))+{{offset}}:value;' },
    { id: 'blink', name: 'Blink', tag: 'Opacité', target: 'opacity', desc: 'Clignotement doux ou franc.',
      params: [{ k: 'freq', l: 'Fréquence', min: 0.2, max: 10, step: 0.1, v: 1.5 }, { k: 'soft', l: 'Douceur', min: 0, max: 1, step: 0.05, v: 0.5 }],
      code: '// AppleLAB · Blink\nvar s=Math.sin(time*{{freq}}*2*Math.PI),k={{soft}};\nvalue*(k>0?clamp(0.5+s/(2*k),0,1):(s>0?1:0));' },
    { id: 'delay-follow', name: 'Delayed Follow', tag: 'Position', target: 'position', desc: 'Suit le calque au-dessus avec un retard.',
      params: [{ k: 'delay', l: 'Retard (images)', min: 1, max: 30, step: 1, v: 4 }],
      code: '// AppleLAB · Delayed Follow\nvar L=index>1?thisComp.layer(index-1):thisLayer;\nL.transform.position.valueAtTime(time-{{delay}}*thisComp.frameDuration);' }
  ];
  AL.fillExpr = function (ex, vals) {
    return ex.code.replace(/\{\{(\w+)\}\}/g, function (_, k) {
      var v = vals && vals[k] != null ? vals[k] : (ex.params.filter(function (p) { return p.k === k; })[0] || {}).v;
      return typeof v === 'string' ? v.replace(/["\\]/g, '') : String(v);
    });
  };

  /* ---------------- Thèmes & réglages ---------------- */
  AL.THEMES = [
    { id: 'aurora', name: 'Aurora', sw: ['#5a5cff', '#a44bff', '#00c8ff'] },
    { id: 'graphite', name: 'Graphite', sw: ['#3a3d47', '#0a84ff', '#a9adb8'] },
    { id: 'ocean', name: 'Ocean', sw: ['#0066ff', '#00d2c8', '#2c3cff'] },
    { id: 'sunset', name: 'Sunset', sw: ['#ff5f6d', '#ffb347', '#a23cff'] },
    { id: 'mint', name: 'Mint', sw: ['#00c48c', '#7bffb0', '#0aa3ff'] },
    { id: 'pearl', name: 'Pearl', sw: ['#9fb4ff', '#ffc6e6', '#a8f0ff'] }
  ];
  AL.SETTINGS_DEFAULT = { glass: 0.5, blur: 26, refraction: true, reflections: true, cursorGlow: true, motion: 'full', magnify: true, autoplay: true, sound: false };
})(window);
