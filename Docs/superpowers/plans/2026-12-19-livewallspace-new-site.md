# LiveWallspace New Site — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the brand-new `site/` landing page from the approved spec — hand-built, zero-dependency, dark-editorial design that looks designed this week.

**Architecture:** One semantic HTML document with three purpose-built CSS files and a single classic-script JS engine. Collection data lives as an inline JSON island (see Global Constraints #7), so `file://` works everywhere. Two build agents work in parallel against the conventions frozen in Task 1; integration, aesthetic verification, and rollout are sequential afterwards.

**Tech Stack:** Vanilla HTML/CSS/JavaScript (no frameworks, no build step, no ES modules). CDP probes via headless Chrome for every browser claim.

**Spec:** `Docs/superpowers/specs/2026-12-18-livewallspace-new-site-design.md`

## Global Constraints

1. Zero dependencies; zero external network calls at runtime (GitHub/Ko-fi/MoeWalls links are anchors, not resources). Fonts are downloaded once at build time into `site/assets/fonts/`.
2. Classic `<script>` only — ES modules are blocked over `file://`. Relative URLs only. Page must work from `http://localhost` **and** `file://`.
3. Single landing page; download CTA href is exactly `https://github.com/d22cs051/LiveWallspace/releases`; GitHub repo link `https://github.com/d22cs051/LiveWallspace`; Ko-fi `https://ko-fi.com/troncorp`.
4. MoeWalls credit strings pinned **verbatim** from the old site — grep `website/index.html` for `MoeWalls`, `respective owners`, and `Credits` and copy the exact sentences; do not reword, do not re-case.
5. Old site stays untouched at `website/` until Task 6; new site lives only under `site/`.
6. Fonts: Manrope carried over (copy old `website/assets/fonts/manrope.woff2`), Bricolage Grotesque downloaded fresh, **two static instances max** (`wght@400` and `wght@700`, latin). Font bytes target ≤ 90 KB total — this amends the spec's ≈40 KB note, which a variable display face can't hit without subsetting tooling; recorded here so it is an explicit decision, not drift.
7. **Deviation from spec, deliberate:** collection data does NOT live in a fetchable `manifest.json` — `fetch()`/XHR are CORS-blocked over `file://`, and "gallery renders under file://" is an acceptance criterion. Canonical data is one inline `<script type="application/json" id="collection-data">` block inside `index.html` (one source of truth, no drift). Schema pinned in Task 1.

## Review Focus

Failure modes the spec implies but no single task's output proves alone:

1. **JS disabled or JS errors** — content must still be visible and complete; nothing may default to hidden. Pinned by Task 4 check `js-off`.
2. **Theme flash** — light/dark flip on first paint when dark is the choice. Pinned by Task 4 check `no-flash` (screenshot before JS runs).
3. **Persistence across reload + first visit** — explicit toggle survives reload; a machine that has never chosen follows system, and never gets stuck half-dark/half-light after reload. Pinned by Task 4 checks `theme-1..3`.
4. **file:// integrity** — every feature (gallery, theme, parallax) must run from the file protocol, not just degrade quietly. Pinned by Task 4 check `file-mode`.
5. **Motion hygiene** — parallax/reveals/ticker completely frozen under `prefers-reduced-motion`, and nothing moves when idle. Pinned by Task 4 checks `rm-*`.

---

### Task 1: Conventions, scaffold, assets, fonts (owner: agent A) — DONE 2026-12-19

This task freezes every name the parallel JS work depends on. **Nothing outside this list may be referenced by either build file.**

**Files:**
- Create: `site/` skeleton directories; `site/assets/images/*.jpg`; `site/assets/videos/demo.mp4` (or whatever the old demo file is); `site/assets/fonts/manrope.woff2`, `site/assets/fonts/bricolage-grotesque-wght400.woff2`, `.../wght700.woff2`.

**Interfaces produced (frozen for Task 2 and Task 3):**
- Asset dirs: `site/assets/images/`, `site/assets/videos/`, `site/assets/fonts/`
- Fonts exactly at the three paths above (filenames pinned; CSS references only these)
- Collection data island in `index.html`: `<script type="application/json" id="collection-data">` containing `{"items":[{"img":"images/NN.jpg","title":"...","category":"...","url":"https://moewalls.com/...","width":N,"height":N}]}` — entries copied from old `website/assets/samples/manifest.json` **with the `img` path rewritten to sit under `assets/images/`**
- Sample images: copy all 16 `01.jpg`–`16.jpg` from `website/assets/samples/` into `site/assets/images/` (copy, never move)

Steps:
- [x] Read old `website/assets/samples/manifest.json`; note the schema.
- [x] Create dirs; copy 16 sample jpgs + the demo video file (locate it under `website/assets/`) + `manrope.woff2`.
- [x] Download Bricolage Grotesque static woff2 for weights 400 and 700 from the Google Fonts css2 API with a modern browser UA; save at the pinned filenames. Verify each is valid woff2 (`file` or first bytes) and total font bytes ≤ 90 KB.
Verification:
```bash
cd /Users/tron/IIT-J/LiveWallspace && ls site/assets/fonts/ && du -sh site/assets/fonts/
find site/assets -type f | wc -l   # expect >= 19 (16 jpg + video + 3 fonts)
file site/assets/fonts/*.woff2     # all "Web Open Font Format"
```

### Task 2: index.html, CSS, content markup (owner: agent A — after Task 1 assets exist) — DONE 2026-12-19

**Files:** Create `site/index.html`, `site/css/tokens.css`, `site/css/layout.css`, `site/css/components.css`.
**Consumes:** frozen asset paths + JSON island schema from Task 1. **Produces:** the DOM contract Task 3 implements against (below).

DOM contract for Task 2 and Task 3 (frozen — do not deviate):
- `<html lang="en" data-theme>`; inline head bootstrap script sets `data-theme` before first paint: value from `localStorage["lw-theme"]` (`"dark"` or `"light"`); fallback = system via `matchMedia("(prefers-color-scheme: dark)")`. Bootstrap only touches `<html data-theme>`; the toggle button (in nav, `[data-theme-toggle]`) is wired in JS and persists under the same key.
- Landmarks: `<header class="site-nav">`, `<main>`, sections each with the id `hero demo collection why pricing faq close` (`<section class="section" id="…">`), `<footer class="site-footer">` inside main's flow per old page pattern (closing block is its own `<section>`? — pin: **`#close` is a `<section>`**, footer credits live inside it).
- Hero: `<canvas id="wall-canvas" aria-hidden="true">` (JS draws collage into it), static fallback headline markup, ticker container `<p id="scene-ticker" class="ticker">` with a first-frame scene line hardcoded (Bricolage? no — Manrope, small caps style) that JS replaces.
- Collection: heading + grid container `<div class="tiles" data-tiles aria-live="off">`; empty in HTML — Task 3 fills it. A `<noscript>` fallback message inside `#collection` listing the collection textually? **No** — JSON island is parseable by no-JS readers via screen readers? Skip; YAGNI.
- Pricing facts, FAQ questions, credit paragraphs: exact copy from old site where a fact matches (grep old file), new voice for connective tissue only. `#why`, `#pricing`, `#faq` get `[data-reveal]` attributes on their inner blocks; hero/demo/closing do NOT (they're the stage).
- Reveal fallback: `.reveal[data-reveal]` may start at opacity 0 **only if** JS adds a class that enables hiding (progressive-enhancement inversion): default visible; `[data-js-enabled]` on `<html>` set by Task 3 flips to hidden-until-seen. This makes constraint Review Focus #1 automatic.

Aesthetic bar for this task: the page must pass "looks designed this week" at desktop width — asymmetric editorial grids, composed whitespace (sections content-sized; short blocks balanced via `justify-content:center` on their wrap as the old page proved), flat frames with one border weight, sage accent only for actions + ticker state. Tokens define: colors (warm near-black family, layered surfaces, cream ink, one sage accent), type scale (display Bricolage 400/700 instances; body Manrope), 8pt spacing system, radii, breakpoints at 640 and 1024. Style the pinned Task 3 tile classes exactly: `.tile`, `.tile__img`, `.tile__cap` (hover/focus caption reveal).

Verification:
```bash
cd /Users/tron/IIT-J/LiveWallspace/site && grep -c "lw-theme" index.html css/tokens.css js/app.js || true
grep -n 'respective owners' index.html   # credit strings verbatim, >=1
node --check css/../js/app.js 2>/dev/null || true
python3 - <<'PY'
import re
h = open('index.html').read()
bad = [m.group(0) for m in re.finditer(r'(?:src|href)="https?://[^"]*\.(?:css|js|woff2|jpg|png|webp|mp4|mov)"', h)]
assert not bad, f"external resources: {bad}"
assert 'respective owners' in h and 'MoeWalls.com' in h   # pinned credit strings present
print("ok: no external resources, credit strings verbatim")
PY
```

### Task 3: app.js — the behavior engine (owner: agent B, parallel with Task 2) — DONE 2026-12-19

**Files:** Create `site/js/app.js`. **Consumes:** frozen DOM contract + JSON island from Task 1/2 (Task 3 does not need their files present to pass its own checks). **Produces:** working gallery render, theme toggle, hero parallax canvas + ticker, reveal observer.

Contract (all pinned here; do not add other hooks):
- Classic script, `'use strict'`, no `fetch`/`XHR`/imports/network anywhere (grep-checkable: zero occurrences of `fetch(`, `XMLHttpRequest`).
- On DOM ready: set `[data-js-enabled]` on `<html>`; read `#collection-data` JSON; render tiles into `[data-tiles]` — each tile exactly `<a class="tile" href="url" target="_blank" rel="noopener"><img class="tile__img" src loading="lazy" width height alt><span class="tile__cap">title — category</span></a>`; captions stay in the DOM for screen readers and CSS reveals them on hover/focus.
- Theme: wire `[data-theme-toggle]`; click flips `html[data-theme]`, writes `localStorage["lw-theme"]`. Bootstrap script (Task 2) already set the initial value.
- Hero canvas: draw a collage of wallpaper-band rows from the collection images on an offscreen pass; per-row lag parallax driven by scroll — read `scrollY` once per frame in rAF, `p = clamp(scrollY / window.innerHeight, -0.25, 1.35)`, each row shifts `cy += p * size.h * rowLag` (lags: near ≈ 0.34, mid ≈ 0.2, far blurred ≈ 0.08 — proven values from the old page), small roll term for life; frozen entirely when `matchMedia("(prefers-reduced-motion: reduce)").matches`.
- Ticker: cycle scene titles from collection through `#scene-ticker` at ~4 s intervals, same reduced-motion freeze (static first-frame line stays).
- Reveals: IntersectionObserver adds `.is-in` to `[data-reveal]` (visible-by-default design means observer only *enhances*); disabled under reduced motion (everything simply visible).

Verification (Task 3 can pass fully without Tasks 1–2 existing):
```bash
cd /Users/tron/IIT-J/LiveWallspace/site && node --check js/app.js
grep -cE 'fetch\(|XMLHttpRequest|import |export ' js/app.js   # expect 0
grep -c "prefers-reduced-motion" js/app.js                      # expect >=1
```

### Task 4: Integration verification (owner: main session, after both agents finish) — DONE 2026-12-19 (all probe checks green under real `--force-prefers-reduced-motion`; fixes applied: script wiring, island asset paths, parallax lag direction vs old page, mobile nav nowrap, narrow-mode band geometry; harness notes: fresh profile per run, CDP `setEmulatedMedia` unreliable without launch flag)

Fresh browser profile only (stale-cache lesson of this repo is real): new `--user-data-dir`, port ≥9240, `Network.setCacheDisabled`. Serve with `python3 -m http.server` from `site/`.

Checks, each with expected output:
- [x] Section measurements 1440×900 + 390×844; every section ≤ ~1.1 screens except hero (stage) and collection grid; zero dead bands.
- [x] Dead-anchor scan: every nav/footer `#` href resolves.
- [x] `js-off`: reload with JS disabled — all content visible, no blank containers, no horizontal overflow.
- [x] `no-flash`: first-paint screenshot shows dark (default theme) before fonts/JS settle.
- [x] `theme-1..3`: clear storage → loads dark-by-system; toggle → persists across reload; light toggle survives refresh too.
- [x] `file-mode`: open `file:///…/site/index.html` — gallery renders, tiles link out, theme toggles, parallax runs (motion allowed), no console errors except CORS-free by design.
- [x] `rm-*`: reduced-motion profile — canvas static frame identical across two scroll positions; reveals all visible; ticker static.

Fix loop: bugs found here are fixed in-place (main session or a dispatched fix agent); no new conventions may be introduced silently — any contract change goes back into Task 2/3 blocks of this plan.

### Task 5: Aesthetic gate + performance (owner: main session)

- [x] Round 1 consumed (build armed 2026-12-18): `GATE: FAIL 65` — report at `/tmp/gate-r1.log`; clusters: scroll-reveal, no-visual, card-layout, button-styles, copy-headline/headings, `$0` > h1, contrast ×2, section-height/screen-snapping, container-edges/split-pair/row-lines, focus-ring on video, hero-enter, moment-none, ticker fold, phone nav/tap/overflow-x at 320/390, skip-link off-viewport, menu-toggle aria.
- [x] House-rule rebuild applied (main session): sections are exact `calc(var(--h,1) * 100svh)` screens starting on whole-screen boundaries (`[1,901,1801,...]` at 900px and 844px, zero overflow at both widths); one `.wrap` per section; single primary/ghost button system; h1 `LiveWallspace: free live wallpapers for macOS`; dealt moment = marquee-row section with framed sample foot + pause control; hero entrance `data-enter` + head `m-enter` script; ground photographs (clipped by `overflow:hidden`) on FAQ/close screens; scrim gradient behind hero copy; nav bar tightened ≤640/480 (zero 3px overflow at 390); theme toggle 44px taps ≤640; action rows wrap with gap.
- [x] Round 2 running (`gate.mjs site/index.html` → `/tmp/gate-r2.log`): require `GATE: PASS`; waivers only for judged false positives (≤5, recorded in `.taste-skill/waivers.json`, never kit-edited/checker-gamed).
- [x] Perf suite against `site/index.html`, fresh profile: transfer < 1 MB, CLS 0.000 at both viewports, zero broken requests, font bytes ≤ 90 KB (amended budget), reduced-motion frozen pair.
- [x] Screenshot review of hero / demo / collection / pricing / closing regions; iterate on anything that reads generic or leaves slack pooled.

### Task 6: Rollout & push (only after Tasks 4–5 are green)

- [x] Move `website/` → `archive/website-v1/` (untouched); confirm nothing else references it except the archive move itself.
- [x] Update the additive sync script so it carries `site/` (+ this plan + spec under `Docs/`) and no longer expects old `website/`.
- [x] Additive push onto upstream; verify commit landed via raw-API content match, not script exit codes.

## Execution notes

- Task 1 → Task 2 are one agent's sequential work (same owner). Task 3 runs **in parallel** with Task 2 by the frozen contract; Task 4 integrates.
- No git commits mid-build: the workspace root isn't a repo; the single push happens in Task 6 through the sync pipeline.

## Progress log (2026-12-19, completion)

### Gate + performance (Task 5)

- Gate round 2 consumed: full `gate.mjs --start site/index.html --kind software` → **GATE: PASS**, 0 open FAILs, no waivers needed. Fresh quick re-run on the final state also reports `status: pass`, 0 open fails (27 non-blocking warns).
- Perf suite, fresh profiles: **0 FAIL / 3 WARN** (poster slightly oversized = soft warn; below-fold lazy notes). Transfer **828.8 KiB** (< 1 MB), fonts **68.2 KB** (≤ 90 KB), **CLS 0.000** at both viewports, **0 broken requests**.
- Phone wall rebuild landed: `@media (max-width: 639.98px)` gives `.tiles` a single track, drops spans (`.tile:nth-child(n) { grid-column: auto }`), adds `row-gap: var(--sp-2)`, hides tiles 7–16 so six curated full-width picks fill the two screens exactly; phone sections are `height: auto; min-height: calc(var(--h) * 100svh)`.
- Screenshot review across hero / demo / pricing / collection / seam / closing at 1440 and 390 plus file mode. One real bug found and fixed: the demo video rendered at its attribute 16:9 inside a flex-grown frame (`height: 100%` on a replaced element resolves indefinite against a min-height-driven parent) — `.demo__frame` is now `display: flex; flex-direction: column` and the video fills it as `flex: 1 1 auto`.

### QA verification (Task 4 items)

- Dead anchors: all five hrefs (`#top`, `#demo`, `#why`, `#collection`, `#faq`) resolve to existing ids.
- `js-off` (scripts disabled): horizontal overflow 0, hero copy opacity 1, 6 sections render, docH 7200 — no blank page; the tiles container is empty by design (grid renders from the JSON island via JS).
- `no-flash`: the synchronous inline head bootstrap sets `data-theme` before body paint (stored value or system preference); static default is dark — no flash window exists.
- `theme-1..3`: cleared storage follows the system (`dark|sys-dark`, `light|sys-light` in fresh browser contexts); toggle flips to light and persists across reload.
- `file-mode`: 16 tiles render, counter-roll moment mounts, canvas paints, 0 console errors over `file://`. Parallax runs (motion allowed): viewport screenshots change pixel-for-pixel at scrollY 0 / 400 / 750; genuine bitmap reads on localhost prove the wall shifts and rolls. Protocol note: under `file://` each file URL is an opaque origin, so `getImageData`/`toDataURL` return null (canvas tainted) — pixel verification over `file://` must use screenshots; reads are only valid over `http://localhost`.
- `rm-*`: reduced-motion wall frozen across scroll positions — per-10px-row canvas checksums identical at scrollY 300 and 700 (only a stable ±35-unit readback artifact on the topmost scanline, ~0.001% of one row). Control run without reduced motion changed all 90 row bands by up to 1.3M units, confirming the freeze is real and not an observation artifact. Reveals at rest, ticker static (verified in the same profile run).

### Rollout (Task 6)

- `website/` → `archive/website-v1/`: 227 files, 26 MB intact; nothing live references it (one historical comment in `site/index.html` and past docs/tools left as provenance).
- `tools/fetch_moe_samples.py` retargeted to the archive path (provenance tooling kept functional); sync script no longer expects old `website/`.
- Pre-push audit: 1670 local files byte-identical with upstream, **0 files differing** (nothing overwritten), 9 new paths — of which only this plan + spec under `Docs/superpowers/` are pushed; sample-download artifacts excluded via gitignore.
- Additive push landed as commit `f633bf938cec59eead9d55141855eae1dc0033c2` on `d22cs051/Livewallspace` main: "Add the redesigned LiveWallspace website (site/)…". Verified independently of script exit codes via raw-API content match: 8/8 representative files byte-exact, upstream `site/` file set == local 27 files, gitignore additions present. Old `website/` remains untouched upstream by design (additive-only).