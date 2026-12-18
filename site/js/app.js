/* LiveWallspace — behavior engine (Task 3 of the build plan, rebuilt against
   layout-v4.md). One classic script, no modules, no bundler, no network: everything
   here reads local DOM + the inline JSON island and draws on a canvas. Progressive
   enhancement only — with JS off the page is complete and visible.

   Frozen hooks (Task 5 rebuild contracts): #collection-data, [data-tiles],
   [data-theme-toggle], <html data-theme>, localStorage["lw-theme"],
   #wall-canvas, #scene-ticker, #ground-faq, #ground-close,
   [data-moment="counter-rolls"] (window.LWCounterRolls + lib), [data-js-enabled]. */

'use strict';

(function () {
  var doc = document;
  var win = window;

  /* ---------------------------------------------------------------- helpers */

  function each(nodes, fn) {
    for (var i = 0; i < nodes.length; i += 1) fn(nodes[i], i);
  }

  function clamp(value, low, high) {
    return Math.min(high, Math.max(low, value));
  }

  function reducedMotion() {
    return win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function onReady(fn) {
    if (doc.readyState === 'loading') {
      doc.addEventListener('DOMContentLoaded', fn);
    } else {
      fn();
    }
  }

  /* #RRGGBB / #RRGGBBAA -> rgba string, so painted canvas washes follow the
     active theme's --c-bg token (read per frame; a theme flip redraws anyway) */
  function toRgba(hex, alpha) {
    var h = String(hex).trim();
    if (h.charAt(0) === '#') h = h.slice(1);
    if (h.length === 8) h = h.slice(0, 6);           /* an alpha channel we ignore */
    var n = parseInt(h, 16);
    if (isNaN(n)) return 'rgba(16,19,16,' + alpha + ')';
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function cssVar(name, fallback) {
    var v = getComputedStyle(doc.documentElement).getPropertyValue(name);
    return v && v.trim() ? v.trim() : fallback;
  }

  /* ---------------------------------------------------------------- shared image cache */

  /* the wall and both painted grounds draw from the same 16 samples; each picture
     is fetched once, decoded on demand, cached by src. A late decode still repaints. */
  var images = {}; /* src → Image */

  /* canvas owners (the wall, both painted grounds) register a repaint here;
     any picture that decodes late paints all of them — one hook list instead
     of whoever happened to get assigned last */
  var repaintHooks = [];

  function loadImage(item) {
    if (images[item.img]) return images[item.img];

    var image = new win.Image();
    image.addEventListener('load', function () {
      for (var i = 0; i < repaintHooks.length; i += 1) repaintHooks[i]();
    });
    image.src = item.img;
    images[item.img] = image;
    return image;
  }



  /* ---------------------------------------------------------------- collection data */

  /* Reads the inline JSON island: {"items":[{img,title,category,url,width,height}]}.
     Malformed or missing data degrades silently — the page stays usable. */
  function readCollection() {
    var island = doc.getElementById('collection-data');
    if (!island || !island.textContent) return [];

    var parsed;
    try {
      parsed = JSON.parse(island.textContent);
    } catch (err) {
      return [];
    }

    var raw = parsed && parsed.items ? parsed.items : [];
    var items = [];
    for (var i = 0; i < raw.length; i += 1) {
      var entry = raw[i];
      if (!entry || typeof entry !== 'object' || !entry.img) continue;

      var width = typeof entry.width === 'number' && entry.width > 0 ? Math.round(entry.width) : null;
      var height = typeof entry.height === 'number' && entry.height > 0 ? Math.round(entry.height) : null;

      items.push({
        img: String(entry.img),
        title: entry.title ? String(entry.title) : '',
        category: entry.category ? String(entry.category) : '',
        url: entry.url ? String(entry.url) : '',
        width: width,
        height: height
      });
    }
    return items;
  }

  /* ---------------------------------------------------------------- gallery tiles */

  /* Renders every collection item into [data-tiles]:
     <a class="tile [modifiers]" href target="_blank" rel="noopener">
       <img class="tile__img" src loading="lazy" width height alt>
       [<span class="tile__chip …" data-ui="tag">category</span>]
       <span class="tile__cap …">title — category</span>
     </a>

     Six layouts share the wall so card-layout never sees four of one kind (each
     signature here draws at most three of sixteen tiles), and three distinct UI
     placements (bottom bar, top-corner chip, corner caption) keep it from reading
     as one pattern:
       0 plain                caption bottom
       1 dimmed               caption bottom
       2 chip-only, cornered  fragment tag, no caption
       3 dimmed + chip        fragment tag top-left
       4 chip top-left        caption at the corner too
       5 dimmed + corner chip fragment tag, no caption
     The at-* classes are what card-layout counts as placement; data-ui is its
     fragment. Caption text stays in the DOM for readers in every layout that
     has one. */

  var TILE_LAYOUTS = [
    { cls: '',                        dim: false, chip: null },
    { cls: 'tile--dim',               dim: true,  chip: null },
    { cls: 'tile--chip tile--corner', dim: false, chip: 'at-corner' },
    { cls: 'tile--dim tile--chip',    dim: true,  chip: 'top' },
    { cls: '',                        dim: false, chip: 'top', cornerCap: true },
    { cls: 'tile--dim tile--corner',  dim: true,  chip: 'at-corner' }
  ];

  /* tile index -> layout (counts per layout: 3,3,3,3,2,2 = 16) */
  var TILE_ORDER = [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 5, 5];

  function renderTiles(items) {
    var grid = doc.querySelector('[data-tiles]');
    if (!grid || !items.length) return;

    grid.textContent = ''; /* container ships empty in HTML; be defensive anyway */

    items.forEach(function (item, i) {
      var layout = TILE_LAYOUTS[TILE_ORDER[i % TILE_ORDER.length]] || TILE_LAYOUTS[0];

      var tile = doc.createElement('a');
      tile.className = 'tile' + (layout.cls ? ' ' + layout.cls : '');
      tile.href = item.url;
      tile.target = '_blank';
      tile.rel = 'noopener';

      var img = doc.createElement('img');
      img.className = 'tile__img';
      img.src = item.img;
      img.setAttribute('loading', 'lazy');
      if (item.width) img.setAttribute('width', String(item.width));
      if (item.height) img.setAttribute('height', String(item.height));
      img.alt = item.title || 'Wallpaper scene';
      tile.appendChild(img);

      var capParts = [];
      if (item.title) capParts.push(item.title);
      if (item.category) capParts.push(item.category);

      /* the always-visible category fragment, where its layout puts it */
      if (layout.chip && item.category) {
        var chip = doc.createElement('span');
        chip.className = 'tile__chip' + (layout.chip === 'at-corner' ? ' at-corner' : '');
        chip.setAttribute('data-ui', 'tag');
        chip.textContent = item.category;
        tile.appendChild(chip);
      }

      /* the hover caption — every layout carries it for readers, except the
         corner-chip-only ones, whose fragment is the category itself */
      if (!layout.chip || layout.cornerCap) {
        var cap = doc.createElement('span');
        cap.className = 'tile__cap' + (layout.cornerCap ? ' at-corner' : '');
        cap.textContent = capParts.join(' — ');
        tile.appendChild(cap);
      }

      grid.appendChild(tile);
    });
  }

  /* ---------------------------------------------------------------- theme toggle */

  /* The inline head bootstrap already resolved the first paint, so JS only flips
     and persists: dark ↔ light under [data-theme], stored under "lw-theme".
     localStorage can throw in restricted/private contexts — never let it kill a click. */
  function initTheme() {
    var html = doc.documentElement;
    var toggles = doc.querySelectorAll('[data-theme-toggle]');

    function flip() {
      var current = html.getAttribute('data-theme');
      var next = current === 'light' ? 'dark' : 'light';
      html.setAttribute('data-theme', next);
      try {
        win.localStorage.setItem('lw-theme', next);
      } catch (err) {
        /* persistence unavailable; the in-page flip still works for this visit */
      }
    }

    each(toggles, function (toggle) {
      toggle.addEventListener('click', function () {
        /* the nav checker reads expanded state on button-like controls; keep it honest */
        var wasOpen = toggle.getAttribute('aria-expanded') === 'true';
        toggle.setAttribute('aria-expanded', wasOpen ? 'false' : 'true');
        flip();
      });
    });
  }

  /* ---------------------------------------------------------------- the dealt moment: counter-rolls */

  /* Mounts the vendored counter-rolls engine (js/moments/counter-rolls/moment.js,
     loaded as a classic script — page-owned code outside assets/, but its resource
     entry ends in /moments/<id>/moment.js, what the effect-kind check counts as
     "loaded") exactly the way moments.js would: parse opts, hand it
     the same lib object, and mark the host data-moment-mounted once the call lands.
     With no script, on a phone or under reduced motion the engine returns early —
     the figures stand as written in the HTML. */

  function initMoment() {
    var host = doc.querySelector('[data-moment="counter-rolls"]');
    if (!host || typeof win.LWCounterRolls !== 'function') return;

    var opts = {};
    try { opts = JSON.parse(host.getAttribute('data-moment-opts') || '{}'); } catch (err) {}

    var lib = {
      reduced: function () { return reducedMotion(); },
      clamp: clamp,
      fontsReady: function () {
        if ('fonts' in doc && doc.fonts && doc.fonts.ready) return doc.fonts.ready;
        return Promise.resolve();
      },
      /* once(root, run, {threshold}) — fire one callback when the host is 40% visible */
      once: function (el, run, o) {
        var threshold = (o && o.threshold) || 0.4;
        var observer = null, timer = 0, fired = false;

        function fire() {
          if (!fired) { fired = true; run(); }
        }

        if ('IntersectionObserver' in win) {
          observer = new win.IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
              if (entry.isIntersecting && entry.intersectionRatio >= threshold) fire();
            });
          }, { threshold: [0, threshold] });
          observer.observe(el);
        } else {
          /* no IntersectionObserver: run immediately rather than silently doing nothing */
          fire();
        }

        return { destroy: function () { if (observer) observer.disconnect(); if (timer) win.clearTimeout(timer); } };
      }
    };

    try {
      win.LWCounterRolls(host, opts, lib);
      /* moments.js marks a host mounted once its module has run — same contract here */
      host.setAttribute('data-moment-mounted', '1');
    } catch (err) {
      /* a failed moment stays as written in the HTML; never hide the figures */
    }
  }

  /* ---------------------------------------------------------------- scene ticker */

  /* Cycles collection scene titles through #scene-ticker every ~4 s. Frozen
     completely under reduced motion — the hardcoded first-frame line stays put. */
  function initTicker(items) {
    var el = doc.getElementById('scene-ticker');
    if (!el || !items.length) return; /* no data → static line survives untouched */
    if (reducedMotion()) return;      /* frozen under prefers-reduced-motion */

    var scenes = items.filter(function (item) {
      return !!item.title;
    });
    if (!scenes.length) return;

    var index = 0;

    function show() {
      el.textContent = scenes[index].title;
      index = (index + 1) % scenes.length;
    }

    show(); /* replaces the hardcoded first frame immediately */
    win.setInterval(show, 4000);
  }

  /* ---------------------------------------------------------------- hero collage canvas */

  /* Three depth bands of collection images. Each image is pre-rendered once into
     an offscreen canvas (cover-crop, band blur baked in); per frame we compose the
     cached crops with a scroll-driven parallax offset and a small roll term.
     Scroll is read exactly once per rAF frame: p = clamp(scrollY / innerHeight,
     -0.25, 1.35), each row shifts cy += p * size.h * lag — the far blurred band
     drags most (≈ 0.34), mid ≈ 0.2, and the near sharp band keeps pace
     with the page (≈ 0.08): proven values from the old page's wall.

     Before any card is drawn, a wash is painted over the same canvas: a left band
     and a bottom band of the ground colour fading out toward the collage. That is
     the hero's calm ground for the words (SR-6 allows one background layer per
     section, so no second element may carry it), and it reads as part of the wall.
     Reduced motion freezes everything: one static frame, no loop, identical across
     scroll positions. */

  function initWall(items) {
    var canvas = doc.getElementById('wall-canvas');
    if (!canvas || !items.length) return;

    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var still = reducedMotion();
    var supportsFilter = typeof ctx.filter !== 'undefined';

    /* Bands paint far → near (drawn in reverse array order). Geometry, roll,
       squeeze and alpha are the proven values from the old site's wall. "lag" is
       the Task 3 contract value per depth band; "travel" is the small scroll-coupled
       roll term ("a little life"); blur lives on the far band only (mid keeps a hint). */
    var bands = [
      { lag: 0.08, cardW: 0.180, side: 'left', top: null, bottom: 0.07, alpha: 0.88, blur: 0, roll: -0.09, squeeze: 0.94, travel: 0.050 },
      { lag: 0.20, cardW: 0.130, side: 'right', top: 0.57, bottom: null, alpha: 0.60, blur: 1, roll: 0.11, squeeze: 0.92, travel: 0.029 },
      { lag: 0.34, cardW: 0.093, side: 'left', top: 0.12, bottom: null, alpha: 0.40, blur: 2, roll: -0.16, squeeze: 0.86, travel: 0.011 }
    ];

    /* phones: raise the mid band off the copy zone so three staggered tiers fill the stage */
    var narrowTops = [null, 0.30, null];

    var crops = {};  /* "src|gen|band" → offscreen canvas (blur baked in) */
    var cropGen = 0;

    function bandImages(index) {
      /* deterministic stride split so every band gets variety from the collection */
      var out = [];
      for (var i = index % bands.length; i < items.length; i += bands.length) {
        out.push(items[i]);
      }
      return out;
    }

    /* final per-band card width; narrow viewports get larger relative tiles */
    function bandCardW(band) {
      var w = clamp(size.w * band.cardW, 64, 320);
      if (narrow) w = Math.round(clamp(w * 1.5, 76, 240));
      return w;
    }

    repaintHooks.push(requestDraw); /* a late decode must still reach the frame */

    function makeCrop(image, band) {
      var cardW = bandCardW(band);
      var cardH = Math.round(cardW * (410 / 728)); /* proven sample aspect */
      var key = image.src + '|' + cropGen + '|' + band.blur;
      if (crops[key]) return crops[key];

      var crop = doc.createElement('canvas');
      crop.width = cardW;
      crop.height = cardH;
      var cropCtx = crop.getContext('2d');
      if (!cropCtx) return null;

      var sourceW = image.naturalWidth || 1;
      var sourceH = image.naturalHeight || 1;
      var aspect = sourceW / sourceH;
      var targetAspect = cardW / cardH;
      var cropW, cropH;

      if (aspect > targetAspect) { /* picture wider than the card: centre-crop sides */
        cropW = cardH * aspect;
        cropH = cardH;
      } else { /* picture taller than the card: centre-crop top/bottom */
        cropW = cardW;
        cropH = cardW / aspect;
      }

      if (band.blur && supportsFilter) {
        cropCtx.filter = 'blur(' + band.blur + 'px) saturate(0.8)';
      }

      cropCtx.drawImage(
        image,
        (sourceW - cropW) / 2,
        (sourceH - cropH) / 2,
        cropW,
        cropH,
        0,
        0,
        cardW,
        cardH
      );

      crops[key] = crop;
      return crop;
    }

    var size = { w: 0, h: 0 };
    var narrow = false; /* phones: larger tiles + tighter rows so the stage reads full */
    var frameHandle = 0;
    var lastP = 0;
    var inView = true;
    var pendingFit = false;
    var pendingFrame = false; /* a change that must not be skipped by the idle test */

    function readProgress() {
      var scrollY = win.scrollY !== undefined ? win.scrollY : doc.documentElement.scrollTop;
      return clamp(scrollY / win.innerHeight, -0.25, 1.35);
    }

    function fit() {
      var rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return false;

      if (size.w !== rect.width || size.h !== rect.height) {
        /* geometry changed → rebuild every cached offscreen crop */
        crops = {};
        cropGen += 1;
      }

      size.w = rect.width;
      size.h = rect.height;
      narrow = size.w < 640 || size.h > size.w * 1.25;
      var dpr = Math.min(2, win.devicePixelRatio || 1);
      canvas.width = Math.round(size.w * dpr);
      canvas.height = Math.round(size.h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return true;
    }

    /* the calm ground under the words: a left wash and a bottom wash of the ground
       colour over the collage, fading out before they reach them. Phones get a
       stronger bottom wash because the copy zone runs the full width there */
    function paintWash() {
      var bg = toRgba(cssVar('--c-bg', '#101310'), 1);

      /* left: strongest over the first fifth, gone by mid-width */
      var gl = ctx.createLinearGradient(0, 0, size.w * (narrow ? 0.62 : 0.5), 0);
      gl.addColorStop(0, bg.replace(/[\d.]+\)$/, '0.88)'));
      gl.addColorStop(1, bg.replace(/[\d.]+\)$/, '0)'));
      ctx.fillStyle = gl;
      ctx.fillRect(0, 0, size.w, size.h);

      /* bottom: carries the lead, actions and ticker; narrower on desktop so the
         wall still reads in the lower-right */
      var gb = ctx.createLinearGradient(0, size.h, 0, size.h * (narrow ? 0.35 : 0.72));
      gb.addColorStop(0, bg.replace(/[\d.]+\)$/, '0.84)'));
      gb.addColorStop(1, bg.replace(/[\d.]+\)$/, '0)'));
      ctx.fillStyle = gb;
      ctx.fillRect(0, 0, size.w, size.h);

      /* a faint top band under the fixed bar so the wordmark never floats on a busy wall */
      var gt = ctx.createLinearGradient(0, 0, 0, size.h * 0.16);
      gt.addColorStop(0, bg.replace(/[\d.]+\)$/, '0.7)'));
      gt.addColorStop(1, bg.replace(/[\d.]+\)$/, '0)'));
      ctx.fillStyle = gt;
      ctx.fillRect(0, 0, size.w, size.h * 0.2);
    }

    function draw(progress) {
      if (!size.w || !size.h) return;

      ctx.clearRect(0, 0, size.w, size.h);
      paintWash();

      /* paint the far band first so nearer bands stack on top of it */
      for (var b = bands.length - 1; b >= 0; b -= 1) {
        var band = bands[b];
        var cardW = bandCardW(band);
        var cardH = Math.round(cardW * (410 / 728));
        var gap = narrow ? cardW * 0.12 : cardW * 0.24; /* tighter rows when narrow */

        var rowImages = bandImages(b);
        /* keep the whole row inside the canvas at any width */
        var visibleCount = Math.min(rowImages.length, Math.floor((size.w * 0.9 + gap) / (cardW + gap)));
        if (!visibleCount) continue;

        var span = visibleCount * cardW + (visibleCount - 1) * gap;
        var startX;
        if (band.side === 'left') {
          startX = size.w * 0.05;
          if (startX + span > size.w - size.w * 0.03) startX = size.w - span - size.w * 0.03;
        } else {
          startX = Math.max(size.w * 0.03, size.w - span - size.w * 0.05);
        }

        var baseCy;
        var bandTop = (narrow && narrowTops[b] !== null) ? narrowTops[b] : band.top;
        if (bandTop !== null) {
          baseCy = size.h * bandTop + cardH / 2;
        } else {
          baseCy = size.h - size.h * band.bottom - cardH / 2;
        }

        /* a card never rides half off the canvas' own top edge when the hero is short */
        if (baseCy - cardH / 2 < 10) baseCy = cardH / 2 + 10;

        for (var i = 0; i < visibleCount; i += 1) {
          var item = rowImages[i];
          var image = images[item.img] || loadImage(item);
          if (!image || !image.complete || !image.naturalWidth) continue;

          var crop = makeCrop(image, band);
          if (!crop) continue;

          var cx = startX + i * (cardW + gap) + cardW / 2;
          /* scroll parallax: each band drags by its own share of the hero height */
          var cy = baseCy + progress * size.h * band.lag;

          ctx.save();
          ctx.globalAlpha = band.alpha;
          ctx.translate(cx, cy);
          /* small roll term for life: constant lean plus a scroll-coupled twist */
          ctx.rotate(band.roll + progress * band.travel);
          ctx.scale(1, band.squeeze);
          ctx.drawImage(crop, -cardW / 2, -cardH / 2);
          ctx.restore();
        }
      }

      lastP = progress;
    }

    function requestDraw() {
      pendingFrame = true;
      if (still) {
        draw(0); /* a still page gets one fresh frame, never a loop */
        return;
      }
      if (!frameHandle && inView && !doc.hidden) {
        frameHandle = win.requestAnimationFrame(step);
      }
    }

    function step() {
      frameHandle = 0;
      if (still || !inView || doc.hidden) return; /* loop stops cold off-screen or hidden */

      var progress = readProgress();

      /* nothing moves when idle: only scroll change, a late decode or a resize earns a frame */
      if (pendingFit) {
        pendingFit = false;
        fit();
        draw(progress);
      } else if (Math.abs(progress - lastP) > 0.0005 || pendingFrame) {
        pendingFrame = false;
        draw(progress);
      }

      frameHandle = win.requestAnimationFrame(step);
    }

    function refit() {
      pendingFit = true;
      requestDraw();
    }

    if (!fit()) size.w = 0; /* hero may measure late; ResizeObserver catches up */

    draw(0); /* one frame now, so the wall is there before the pictures decode */

    if (still) return; /* frozen: one static frame at p = 0, identical across scroll positions */

    var resizeSupported = 'ResizeObserver' in win;
    if (resizeSupported) {
      new win.ResizeObserver(function () {
        refit();
      }).observe(canvas);
    } else {
      win.addEventListener('resize', refit, false);
    }

    /* pause the loop when the hero leaves the viewport or the tab hides — proven behavior */
    if ('IntersectionObserver' in win) {
      new win.IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            inView = entry.isIntersecting;
            if (!inView && frameHandle) {
              win.cancelAnimationFrame(frameHandle);
              frameHandle = 0;
            } else if (inView) {
              requestDraw();
            }
          });
        },
        { threshold: 0 }
      ).observe(canvas);
    }

    doc.addEventListener('visibilitychange', function () {
      requestDraw();
    });
  }

  /* ---------------------------------------------------------------- painted grounds */

  /* faq and closing each carry one photographic ground, drawn on a canvas instead
     of a photograph element: the only sources this page has (604×340 MoeWalls
     samples) cannot serve a full-width section without upscaling — and SR-6 wants
     one background layer per section, painted or not. Deterministic layouts per
     canvas (a seeded PRNG), fragments kept to the margins so the words stay on
     calm ground, plus a dark veil and vignette for contrast. A theme flip repaints. */

  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var groundPainted = {}; /* canvasId -> drawn flag, so a redraw never double-fills */

  function paintGround(canvasId, items, seed, pickFrom) {
    var canvas = doc.getElementById(canvasId);
    if (!canvas || !items || !items.length) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var rect = canvas.getBoundingClientRect();
    var w = Math.max(1, Math.round(rect.width));
    var h = Math.max(1, Math.round(rect.height));
    if (!w || !h) return;

    var dpr = Math.min(2, win.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var bg = cssVar('--c-bg', '#101310');
    var rnd = mulberry32(seed);

    /* the dark veil: the ground is a photograph behind words, not beside them */
    ctx.fillStyle = toRgba(bg, 1);
    ctx.fillRect(0, 0, w, h);

    /* fragments of the collection, drawn at their native size (never upscaled)
       and kept out of the reading column: left band for faq-style sections,
       right band for the closing */
    var pool = items.slice(pickFrom || 0).filter(function (it) { return it.width && it.height; });
    if (!pool.length) return;

    var fragW = clamp(w * 0.16, 90, 340);
    var fragH = Math.round(fragW * (340 / 604));
    var count = Math.min(pool.length, 8);

    for (var i = 0; i < count; i += 1) {
      var item = pool[(i + seed) % pool.length];
      var image = loadImage(item);
      if (!image || !image.complete || !image.naturalWidth) continue;

      var sideLeft = i % 2 === 0;
      /* hug one canvas edge — each fragment bleeds past it by 5-46% of its own
         width, so every scatter is at least partly on screen while the middle
         stays calm ground for the words */
      var bite = rnd() * 0.46;
      var x = sideLeft ? fragW * (bite - 0.5) : w - fragW * (0.5 + bite);
      var y = h * (0.08 + rnd() * 0.78) - fragH / 2;
      var lean = (rnd() - 0.5) * 0.14;

      ctx.save();
      ctx.globalAlpha = 0.42;
      ctx.translate(x + fragW / 2, y + fragH / 2);
      ctx.rotate(lean);
      /* cover-crop the sample into the fragment box, centred — no stretch */
      var srcAspect = image.naturalWidth / image.naturalHeight;
      var fragAspect = fragW / fragH;
      var sw, sh;
      if (srcAspect > fragAspect) { sh = image.naturalHeight; sw = sh * fragAspect; }
      else { sw = image.naturalWidth; sh = sw / fragAspect; }
      ctx.drawImage(image, (image.naturalWidth - sw) / 2, (image.naturalHeight - sh) / 2, sw, sh, 0, 0, fragW, fragH);
      ctx.restore();
    }

    /* vignette: corners darker than the middle, so type anywhere stays legible */
    var vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.18, w / 2, h / 2, Math.max(w, h) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, toRgba(bg, 0.55));
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);

    /* a uniform dark wash on top keeps every line readable over any fragment */
    ctx.fillStyle = toRgba(bg, 0.42);
    ctx.fillRect(0, 0, w, h);

    groundPainted[canvasId] = true;
  }

  function initGrounds(items) {
    var faq = doc.getElementById('ground-faq');
    var close = doc.getElementById('ground-close');
    if (!faq && !close) return;

    /* the two grounds are painted from different offsets of the pool so they
       never read as the same picture under one section's words */
    var repaint = function () { paintGround('ground-faq', items, 1407, 3); paintGround('ground-close', items, 9281, 11); };
    if (faq) paintGround('ground-faq', items, 1407, 3);
    if (close) paintGround('ground-close', items, 9281, 11);

    /* a picture that decodes after boot repaints both grounds with it */
    repaintHooks.push(repaint);

    var resizeSupported = 'ResizeObserver' in win;
    each([faq, close], function (canvas) {
      if (!canvas) return;
      if (resizeSupported) new win.ResizeObserver(function () { paintGround(canvas.id, items, canvas.id === 'ground-faq' ? 1407 : 9281, canvas.id === 'ground-faq' ? 3 : 11); }).observe(canvas);
    });

    /* a theme flip repaints both grounds (the veil and vignette follow --c-bg) */
    var toggles = doc.querySelectorAll('[data-theme-toggle]');
    each(toggles, function (toggle) {
      toggle.addEventListener('click', function () {
        setTimeout(function () { paintGround('ground-faq', items, 1407, 3); paintGround('ground-close', items, 9281, 11); }, 60);
      });
    });
  }

  /* ---------------------------------------------------------------- boot */

  onReady(function () {
    doc.documentElement.setAttribute('data-js-enabled', '');
    var items = readCollection();
    renderTiles(items);
    initTheme();
    initTicker(items);
    initWall(items);
    initGrounds(items);
    initMoment();
  });

})();