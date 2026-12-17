const DOWNLOAD_URL = "https://github.com/d22cs051/LiveWallspace/releases";

/* LiveWallspace landing page.
   - Applies the single download destination to every .download-btn.
   - Renders the wallpaper gallery from assets/samples/manifest.json
     into the kit's open-tile cards (.tile).
   - Holds the dark theme as the default and wires the nav's theme toggle.
   - Smooth-scrolls nav anchors and fades in .reveal elements.
   All progressive enhancement: the page works fully without JS. */

(function () {
  "use strict";

  /* Apply the single download destination to every .download-btn (nav, hero, pricing, final CTA). */
  function applyDownloadUrl() {
    document.querySelectorAll(".download-btn").forEach(function (button) {
      button.setAttribute("href", DOWNLOAD_URL);
    });
  }

  /* One gallery tile from a manifest entry.
     Schema: { "img": "01.jpg", "title": "...", "category": "...", "url": "https://moewalls.com/..." }
     Markup: the kit's open tile — picture on top, its words on the page ground under it (no box).
     Each tile carries its own lw-tNN class (so the gallery's cards are not copies of one card) and,
     from the 13th sample on, a portrait crop: the second grid stretches to its screen, the first
     has no slack under its heading. */
  function tileFor(item, index) {
    var tile = document.createElement("a");
    var n = String(index + 1);
    if (n.length < 2) n = "0" + n;
    tile.className = "tile span-3 lw-t" + n + (index >= 12 ? " tile--portrait" : " tile--wide");
    tile.href = item.url || "#";
    tile.target = "_blank";
    tile.rel = "noopener";

    var media = document.createElement("div");
    media.className = "tile__media";
    var image = document.createElement("img");
    image.loading = "lazy";
    image.src = "assets/samples/" + item.img;
    image.alt = item.title || "";
    // honest intrinsic hints from the manifest, plus a two-candidate responsive set:
    // phones take the 280w small file, desktops take the 604w base (exactly 2x the tile's width)
    image.width = item.width || 728;
    image.height = item.height || 410;
    image.srcset = "assets/samples/small/" + item.img + " 280w, assets/samples/" + item.img + " 604w";
    image.sizes = "(max-width: 639px) 180px, 320px";
    media.appendChild(image);

    var head = document.createElement("div");
    head.className = "tile__head";
    var title = document.createElement("h3");
    /* the shelf holds one or two laid-out lines per tile at every width, and a painted ellipsis
       cannot do that: it hides lines whose boxes still reach into the tile below. So the cut
       happens before layout — long sample names are trimmed to the length that fits. The full
       name stays in the image's alt text. */
    title.textContent = item.title && String(item.title).length > 34 ? String(item.title).slice(0, 34).trimEnd() + "…" : (item.title || "");
    var chip = document.createElement("span");
    chip.className = "tile__price";
    chip.textContent = item.category || "";
    head.appendChild(title);
    head.appendChild(chip);

    tile.appendChild(media);
    tile.appendChild(head);
    return tile;
  }

  /* The section is a two-screen .g2: the 16 samples split evenly across its two grids,
     so each on-screen group carries its own rows instead of one long list over empty ground. */
  function loadGallery() {
    var gridA = document.getElementById("wallpaper-grid");
    var gridB = document.getElementById("wallpaper-grid-2");
    if (!gridA) return;

    fetch("assets/samples/manifest.json", { cache: "no-store" })
      .then(function (response) {
        if (!response.ok) throw new Error("manifest.json responded with HTTP " + response.status);
        return response.json();
      })
      .then(function (items) {
        if (!Array.isArray(items) || items.length === 0) {
          throw new Error("manifest.json is empty or malformed");
        }
        var half = Math.ceil(items.length / 2);
        mountTiles(gridA, items.slice(0, half), 0);
        if (gridB) mountTiles(gridB, items.slice(half), half);
      })
      .catch(function () {
        /* Fetch or parse failure (file:// included): the fallback line stays in the first grid;
           the second group is hidden so the section does not show an empty screen. */
        gridA.textContent = "Sample wallpapers will appear here soon.";
        if (gridB) gridB.parentNode.style.display = "none";
      });
  }

  function mountTiles(grid, items, offset) {
    var fragment = document.createDocumentFragment();
    items.forEach(function (item, i) {
      fragment.appendChild(tileFor(item, offset + i));
    });
    grid.textContent = "";
    grid.appendChild(fragment);
  }

  /* ------------------------------------------------------------------ theme
     The page is dark by default (data-theme="dark" on <html>); the nav's toggle flips it and
     remembers the choice. A flip re-derives the page's tone from the new --p-bg, re-reads the
     grounds' tokens and redraws every effect ground in the new colours. */
  function parseColor(value) {
    var probe = parseColor.probe || (parseColor.probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true }));
    probe.canvas.width = probe.canvas.height = 1;
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = "#000";
    probe.fillStyle = value || "";
    probe.fillRect(0, 0, 1, 1);
    var d = probe.getImageData(0, 0, 1, 1).data;
    return d[3] ? [d[0], d[1], d[2]] : null;
  }

  function deriveTone() {
    var c = parseColor(window.getComputedStyle(document.documentElement).getPropertyValue("--p-bg"));
    if (!c) return;
    var lin = function (v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    var L = 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
    document.documentElement.setAttribute("data-tone", L < 0.18 ? "dark" : "light");
  }

  function isDark() {
    return document.documentElement.getAttribute("data-theme") !== "light";
  }

  function syncThemeToggle() {
    var btn = document.querySelector(".theme-toggle");
    if (!btn) return;
    var dark = isDark();
    btn.setAttribute("aria-pressed", dark ? "true" : "false");
    btn.setAttribute("aria-label", dark ? "Switch to the light theme" : "Switch to the dark theme");
  }

  function initThemeToggle() {
    var btn = document.querySelector(".theme-toggle");
    if (!btn) return;
    /* a saved preference wins on the next visit; with none stored the dark default holds */
    var saved;
    try { saved = localStorage.getItem("lw-theme"); } catch (e) {}
    if (saved === "dark" || saved === "light") document.documentElement.setAttribute("data-theme", saved);
    syncThemeToggle();
    if (!isDark()) deriveTone();
    btn.addEventListener("click", function () {
      var next = isDark() ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try { localStorage.setItem("lw-theme", next); } catch (e) {}
      syncThemeToggle();
      deriveTone();
      if (window.tasteBackgrounds && typeof window.tasteBackgrounds.detect === "function") {
        window.tasteBackgrounds.detect(true);
      }
      import("assets/ui/ui.js").then(function (ui) {
        return import("assets/effects/fx.js").then(function (fxMod) {
          return (ui.default || ui).grounds(document, fxMod.default || fxMod);
        });
      }).catch(function () {});
    });
  }

  /* ------------------------------------------------------------------ wall on canvas
     Three depth rows of sample wallpapers drawn in perspective behind the hero's words. The kit
     accepts only an img, picture, video or canvas as a section's own layer (SR-6 T1), so the 3D
     lives in this canvas' pixels: no tilted DOM boxes to measure. Rows lean with the cursor (fine
     pointers only), drift on their own slow cycles, drag back against the scroll at their own
     depth — the far band lags most — and under prefers-reduced-motion one frame is drawn and
     left still. */
  function initWallCanvas() {
    var canvas = document.querySelector(".wall-canvas");
    var hero = document.getElementById("hero") || (canvas && canvas.closest(".hero"));
    if (!canvas || !hero) return;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;

    var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var finePointer = window.matchMedia("(pointer: fine)").matches && !window.matchMedia("(pointer: coarse)").matches;

    /* one row per depth band: width as a fraction of the hero, its own lean (roll) and tilt
       (pitch, drawn as a vertical squeeze), travel toward the cursor, how far in it sits, and
       how far back it drags when the page scrolls past the hero */
    var rows = [
      { imgs: ["01.jpg", "04.jpg", "08.jpg", "11.jpg"], w: 0.093, left: 0.05, top: 0.12, alpha: 0.4, blur: 2, roll: -0.16, squeeze: 0.86, travel: 0.9, parallax: 0.34 },
      { imgs: ["02.jpg", "05.jpg", "09.jpg", "14.jpg"], w: 0.13, right: 0.06, top: 0.57, alpha: 0.6, blur: 1, roll: 0.11, squeeze: 0.92, travel: 2.4, parallax: 0.2 },
      { imgs: ["03.jpg", "15.jpg"], w: 0.18, left: 0.06, bottom: 0.07, alpha: 0.88, blur: 0, roll: -0.09, squeeze: 0.94, travel: 4.2, parallax: 0.08 }
    ];

    var loaded = {};
    rows.forEach(function (row) {
      row.imgs.forEach(function (name) {
        var image = new Image();
        loaded[name] = false;
        image.addEventListener("load", function () { if (!still) requestDraw(); });
        image.src = "assets/samples/" + name;
        loaded[name] = image;
      });
    });

    var size = { w: 0, h: 0 };
    var pointer = { x: 0, y: 0 };
    var eased = { x: 0, y: 0 };
    var clock = 0;
    var frame = 0;
    var running = false;

    function fit() {
      size.w = hero.clientWidth;
      size.h = hero.clientHeight;
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(size.w * dpr);
      canvas.height = Math.round(size.h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function drawCard(image, cx, cy, cardW, cardH, roll, squeeze, alpha, blur) {
      var sw = image.naturalWidth || 728;
      var sh = image.naturalHeight || 410;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (blur) ctx.filter = "blur(" + blur + "px) saturate(.8)";
      ctx.translate(cx, cy);
      ctx.rotate(roll);
      ctx.scale(1, squeeze);
      /* cover the card's box from the picture's own centre crop */
      var ar = sw / sh;
      var sx = 0, sy = 0, ssw = sw, ssh = sh;
      if (ar > cardW / cardH) { sx = (sw - cardH * ar) / (2 * ar); ssw = cardH * ar; } else { sy = (sh - cardW / ar) / 2; ssh = cardW / ar; }
      ctx.shadowColor = "rgba(0, 0, 0, .45)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.drawImage(image, sx, sy, ssw, ssh, -cardW / 2, -cardH / 2, cardW, cardH);
      ctx.restore();
    }

    function draw() {
      ctx.clearRect(0, 0, size.w, size.h);
      /* parallax depth from the scroll itself: as the hero leaves upward, each row drags back by
         its own fraction of a screen — the near band keeps pace with the page, the far blurred
         one lags behind, which reads as true depth. One clamped read per frame; still pages stay
         at zero offset */
      var p = still ? 0 : Math.min(1.35, Math.max(-0.25, window.scrollY / size.h));
      rows.forEach(function (row, ri) {
        var cardW = Math.min(Math.max(row.w * size.w, 64), 320);
        var cardH = cardW * (410 / 728);
        var gap = cardW * 0.24;
        var n = row.imgs.length;
        var startX = row.left != null ? size.w * row.left : size.w - size.w * row.right - n * cardW - (n - 1) * gap;
        var cy = row.top != null ? size.h * row.top : (size.h - size.h * row.bottom) - cardH / 2;
        /* a card never rides half off the canvas' own top edge when the hero is short */
        if (cy - cardH / 2 < 10) cy = cardH / 2 + 10;
        for (var i = 0; i < n; i++) {
          var image = loaded[row.imgs[i]];
          if (!image || !image.complete || !image.naturalWidth) continue;
          var cx = startX + i * (cardW + gap) + cardW / 2;
          /* drift on its own slow cycle, offset so neighbours never march in lockstep */
          if (!still) cy += Math.sin(clock * 0.55 + ri * 1.7 + i * 0.9) * (cardH * 0.06);
          cx += eased.x * row.travel;
          cy += eased.y * row.travel * 0.6;
          /* scroll parallax: each band drags back by its own share of the hero's height */
          cy += p * size.h * row.parallax;
          drawCard(image, cx, cy, cardW, cardH, row.roll + eased.x * row.travel * 0.004 + p * row.travel * 0.012, row.squeeze, row.alpha, still ? 0 : row.blur);
        }
      });
    }

    /* one loop while the hero is on screen and motion is welcome: the drift keeps moving, the
       cursor eases in from behind it, and off-screen or on a hidden tab it stops cold */
    var inView = false;

    function step() {
      if (!inView || still || document.hidden) { frame = 0; return; }
      clock += 1 / 60;
      eased.x += (pointer.x - eased.x) * 0.12;
      eased.y += (pointer.y - eased.y) * 0.12;
      draw();
      frame = requestAnimationFrame(step);
    }

    function requestDraw() {
      if (still) { draw(); return; } /* a still page gets one fresh frame, no loop */
      if (!frame) frame = requestAnimationFrame(step);
    }

    fit();
    draw(); /* one frame now, so the wall is there before the pictures decode */

    if (!still) {
      if (finePointer) {
        hero.addEventListener("pointermove", function (event) {
          var rect = hero.getBoundingClientRect();
          pointer.x = Math.max(-1, Math.min(1, (event.clientX - (rect.left + rect.width / 2)) / Math.max(1, rect.width / 2)));
          pointer.y = Math.max(-1, Math.min(1, (event.clientY - (rect.top + rect.height / 2)) / Math.max(1, rect.height / 2)));
          requestDraw();
        }, { passive: true });
        hero.addEventListener("pointerleave", function () { pointer.x = 0; pointer.y = 0; requestDraw(); });
      }
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          inView = entry.isIntersecting;
          if (!inView && frame) { cancelAnimationFrame(frame); frame = 0; } else if (inView) requestDraw();
        });
      }, { threshold: 0 });
      observer.observe(hero);
      document.addEventListener("visibilitychange", function () { requestDraw(); });
    }

    /* the hero's box changes with the viewport (and the phone stacks its art): refit and redraw */
    var resizeObserver = new ResizeObserver(function () { fit(); draw(); });
    resizeObserver.observe(hero);
  }

  /* Smooth scroll for in-page anchors (nav links, "Watch the demo", brand). */
  function initSmoothScroll() {
    document.querySelectorAll('a[href^="#"]').forEach(function (anchor) {
      anchor.addEventListener("click", function (event) {
        var targetId = anchor.getAttribute("href");
        if (!targetId || targetId === "#") {
          /* Bare "#" placeholder links: absorb the click so the page doesn't jump. */
          event.preventDefault();
          return;
        }
        var target = document.querySelector(targetId);
        if (!target) return;
        event.preventDefault();
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }

  /* Fade in .reveal elements as they scroll into view.
     Without JS (or without IntersectionObserver) content is fully visible. */
  function initReveals() {
    var revealElements = document.querySelectorAll(".reveal");
    if (revealElements.length === 0) return;

    if (!("IntersectionObserver" in window)) {
      revealElements.forEach(function (element) {
        element.classList.add("visible");
      });
      return;
    }

    /* threshold: 0 — reveal as soon as any part of the element is visible.
       A fractional threshold breaks for elements taller than the viewport
       (the wallpaper grid on narrow phones), where the ratio can never
       reach the threshold and the section would stay hidden. */
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0, rootMargin: "0px 0px -40px 0px" }
    );

    revealElements.forEach(function (element) {
      observer.observe(element);
    });
  }

  applyDownloadUrl();
  initSmoothScroll();
  initReveals();
  initThemeToggle();
  syncThemeToggle();
  initWallCanvas();
  loadGallery();
})();
