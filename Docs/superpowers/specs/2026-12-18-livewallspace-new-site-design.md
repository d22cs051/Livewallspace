# LiveWallspace — New website, from scratch

Status: approved in design discussion (direction A); this spec is the single source of truth for the build.
Date: 2026-12-18

## Goals

Replace the current landing page with a brand-new, hand-built site for the same product: LiveWallspace, a free macOS menu-bar app that sets live wallpapers from a community library of 10,000+ scenes, with sample footage credited to MoeWalls. The new site must look like it was designed and written this week — fresh tokens, fresh structure, no inherited code or class names from the old one.

Non-goals:
- No sub-pages beyond the single landing page (no gallery page, no changelog, no docs site in this build).
- No build tooling, no frameworks, no dependencies, no external network calls at runtime.
- No re-design of the app itself; the site only markets and demos it.

## Locked decisions (user-confirmed)

1. Cleanup = archive, never delete. The current `website/` moves untouched to `archive/website-v1/`. Nothing else in the workspace changes.
2. New site lives in a new top-level directory: `site/`.
3. Same product, same core facts (Free/$0 forever, 10,000+ wallpapers, native-resolution support, local import, MoeWalls credit), single landing page, entirely new form.
4. Design direction A: refined dark editorial — warm near-black base, sage accent, self-hosted variable fonts, asymmetric grids, content-sized sections with composed whitespace.
5. Hard constraints carried from every previous round: zero-dependency static HTML/CSS/JS; relative URLs only; must work over `http://localhost` and from `file://`; no CDNs; single page; download link is the GitHub releases page; MoeWalls credit strings pinned exactly as before.

## Information architecture

One scroll narrative, eight anchors:

1. **Header** — minimal sticky nav: wordmark/logo, links (Demo → Collection → Why free → FAQ), one persistent "Download for macOS" button, theme toggle.
2. **Hero (`#hero`)** — full-screen wallpaper collage canvas with depth parallax and the live "now playing" ticker; product line + one subline; primary download CTA. This is a stage: it fills exactly one screen and stays alive as you scroll (signature moments below).
3. **Demo (`#demo`)** — heading + subline, then the 15-second MoeWalls sample video in a full-bleed frame sized to its content height; native controls, poster from local assets. No account wall, no autoplay hijacking.
4. **Collection (`#collection`)** — curated grid of sample wallpaper photos rendered from `site/manifest.json`; each tile reveals its title/source on hover (and always shows a caption for keyboard users); lazy-loaded below the fold; images carry explicit width/height to hold CLS at 0.
5. **Why it's free (`#why`)** — short statement section: no account, no subscription, the library comes from MoeWalls and stays out of your way while you work. Two or three sentences plus two quiet fact rows; nothing more.
6. **Pricing (`#pricing`)** — $0 forever in the stat size, the plan facts as a compact list (native resolution, local MP4/MOV import, macOS 26+, settings sync), one download CTA. Fills roughly one screen; if its content is shorter than that, slack is balanced above and below instead of pooling at the foot.
7. **FAQ (`#faq`)** — five questions from the old site's facts (is it free, supported macOS versions, per-monitor wallpapers, battery behavior, own-video import) as native `<details>` accordions; keyboard-friendly, chevron-only styling.
8. **Closing + credits (`#close`)** — "Make your desktop move" heading, download CTA, muted subline, footer link columns (Page / Elsewhere: GitHub, Ko-fi), and the exact pinned credit block: sample wallpapers and the demo video are from MoeWalls.com, artwork and video remain their owners' property, Credits link.

## Visual system

Tokens live in `site/css/tokens.css` as CSS custom properties on `:root`, dark default; a `[data-theme="light"]` scope re-maps them (persisted via `localStorage`).

- Base: warm near-black (`#0b0f12` family) with layered surfaces one step lighter; cream/ivory ink; one sage accent used only for actions and the "now playing" state.
- Type: self-hosted variable woff2, three families maximum — **Bricolage Grotesque** (variable weights, OFL) for headings, Manrope (variable, carried over) for body, and the system monospace stack for tabular meta text. Subsets small enough to keep font bytes ≈ 30–40 KB total. One type scale defined once, used identically everywhere. Exact hex values are an implementation detail recorded in `tokens.css`; the palette *family* (warm near-black base, layered surfaces, cream ink, sage accent) is fixed by this spec.
- Rhythm: 8pt baseline grid; section padding sized by content (`padding-block` from the scale), not a fixed screen fraction; 12-column asymmetric grids with deliberate offsets; max content width ~1200px.
- No dead space: sections take their content's height; short blocks centre themselves so slack splits evenly rather than pooling below (same balancing principle the old page proved).
- Components: frames without kit chrome — flat rectangles, one border weight, subtle radius; buttons with a single hover state; links underlined only where it aids scanning.

## Motion & accessibility

- Hero collage: scroll-linked depth parallax read once per frame from `scrollY` — near band moves with the page, far blurred band lags most; small roll term for life. Frozen entirely under `prefers-reduced-motion`.
- Reveal-on-scroll: gentle fade/translate on section content via IntersectionObserver, disabled under reduced motion and never hiding anything (fallback visible).
- Hover feedback only on interactive elements; no animated decoration on static text.
- Semantics first: real landmark elements, correct heading order (`h1` hero → `h2` sections), alt text on every image including samples, visible focus styles, AA contrast for all text sizes, `<details>`/`<summary>` for accordions, buttons are real `<a class="btn">` / `<button>`.

## Technical architecture

- `site/index.html` — semantic single page; anchors above; manifest referenced, gallery rendered by script.
- `site/css/tokens.css`, `site/css/layout.css`, `site/css/components.css` — three purpose-built files, load order fixed, no inline styles in the HTML beyond a tiny theme bootstrap.
- `site/js/app.js` — one classic (non-module) script: renders the gallery from `manifest.json`, persists theme (system preference first, explicit choice wins), drives hero canvas + parallax + ticker, wires reveals. Classic scripts because ES modules are blocked over `file://`; no imports, no bundler.
- `site/manifest.json` — collection data: sample file, title, source, tags, ordering. Markup never hardcodes images; one render path means one place to fix things.
- Assets copied (not referenced by absolute paths) into `site/assets/`: the sample wallpaper photos and demo video actually used, with the old files untouched in the archive.

## Acceptance criteria (quantitative)

- Total transfer under 1 MB on first load; zero broken requests; no unsized images; font bytes ≤ 40 KB.
- CLS 0.000 across desktop and phone viewport widths at load.
- Page works from `file://` with every feature intact (gallery renders, theme toggle persists, nav scrolls).
- Reduced-motion mode: no parallax drift, reveals frozen visible, ticker static.
- Design-taste gate and perf suite: no regressions relative to the current site's verified state — every finding is either fixed or classified in the verification report as a documented checker-interaction/environment artifact (e.g., the eager image-swap pattern that trips `below-fold images not lazy`, and headless decode-to-fit warnings on source photos).

## Verification plan

Every claim above is measured before anything ships: fresh browser profile (never reuse one that has served stale cached CSS), section measurements at 1440×900 and 390×844, reduced-motion screenshots, theme-toggle persistence across reloads, dead-anchor scan, then the armed gate round and perf suite. Visual confirmation of hero, demo, collection, pricing and closing regions by screenshot review.

## Rollout

1. Move `website/` → `archive/website-v1/` (contents untouched; this repo's sync pipeline already carries `Docs/`, so the spec travels with it on the next additive push).
2. Build `site/` to this spec, verified per the plan above.
3. Additive push onto the upstream repository only after the gate passes; nothing is force-pushed and nothing upstream outside the added paths is touched.