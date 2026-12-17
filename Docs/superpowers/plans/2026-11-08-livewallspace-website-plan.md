# LiveWallspace Website Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a static single-page marketing site for the LiveWallspace macOS app in `website/`, styled like wallspace.app, with MoeWalls sample wallpapers clearly credited, priced at $0.

**Architecture:** Three files — `index.html` (structure + copy), `styles.css` (dark theme, responsive), `main.js` (gallery render from manifest, smooth scroll, reveals). All sample assets are downloaded locally into `website/assets/`; the page references only relative URLs so it works on any static host or from `file://`.

**Tech Stack:** Static HTML/CSS/JS. No build step, no dependencies, no external fonts/CDNs.

**Spec:** `Docs/superpowers/specs/2026-11-08-livewallspace-website-design.md`

## Global Constraints

- Everything lives under `website/` in `/Users/tron/IIT-J/LiveWallspace/`. Nothing else in the repo is modified (except `tools/fetch_moe_samples.py`).
- All `src`/`href` in `index.html` are relative (no leading `/`).
- No external requests at runtime except the MoeWalls post links in gallery cards (`target="_blank"`) — every image/video/font is local.
- Pricing shows **Free / $0** — no Pro tier anywhere.
- Gallery credit line, verbatim: `Sample wallpapers from MoeWalls.com — browse the full 10,000+ collection in-app.`
- Download URL is defined exactly once: `const DOWNLOAD_URL` at the top of `main.js`. Placeholder value: `https://github.com/d22cs051/LiveWallspace/releases`.
- Working tree is not a git repo; after Task 3 the lead proposes an initial commit (user confirms). No commits mid-plan.
- MoeWalls requests use a browser UA (`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36`) and header `Origin: https://moewalls.com`.

## Review Focus

1. **manifest.json missing or corrupt at runtime** → gallery shows the exact fallback string "Sample wallpapers will appear here soon." and the rest of the page works; no uncaught JS error. *Pinned in Task 2 Step 6 + Task 3 Step 3.*
2. **Site served from a subpath (e.g. GitHub Pages `/Livewallspace/`)** → all assets still load because every URL is relative. *Pinned in Task 2 Step 7.*
3. **Wrong/huge demo video shipped** (e.g. the 104 MB Makima file instead of the 8.1 MB one) → `sample-video.mp4` must be 7–9 MB and >5 s long. *Pinned in Task 1 Step 6.*
4. **Gallery thumbnails hotlinked from moewalls.com** (break if MoeWalls changes paths) → every `img` in the manifest is a local file that exists on disk. *Pinned in Task 1 Step 6.*
5. **Mobile overflow** → no horizontal scroll at 390 px. *Pinned in Task 3 Step 4.*

---

### Task 1: MoeWalls sample assets (subagent B)

**Files:**
- Create: `tools/fetch_moe_samples.py`
- Create: `website/assets/samples/{01..16}.jpg`, `website/assets/samples/manifest.json`
- Create: `website/assets/logo.png`, `website/assets/sample-video.mp4`, `website/assets/sample-video-poster.jpg`, `website/assets/screens/{explore,home,library}.png`

**Interfaces:**
- Consumes: nothing (independent of Task 2).
- Produces: `assets/samples/manifest.json` — JSON array, schema `[{"img": "01.jpg", "title": "<post title>", "category": "<category>", "url": "<https://moewalls.com post URL>"}]`, exactly 16 unique entries. Task 2's `main.js` fetches this path and renders cards from it.

- [x] **Step 1: Create asset directories**

Run: `mkdir -p website/assets/samples website/assets/screens`
Expected: no output, exit 0.

- [x] **Step 2: Inspect MoeWalls listing HTML, then write the fetcher**

Fetch `https://moewalls.com/` with the browser UA from Global Constraints, print one `<article>` element to see the real markup (post pages changed before — don't assume). Then write `tools/fetch_moe_samples.py`: parse each article's post URL + title (the title anchor's `href` and `title`), category (category anchor), and the thumbnail — select the **728w** entry from the img `srcset` (fallback: largest available width). Collect 16 posts with unique URLs. Python 3 stdlib only (`urllib`, `re`, `json`).

- [x] **Step 3: Download thumbnails and write the manifest**

Run: `python3 tools/fetch_moe_samples.py`
Downloads each 728 px thumbnail to `website/assets/samples/01.jpg` … `16.jpg` and writes `website/assets/samples/manifest.json` per the schema above.
**Concurrency rule:** if `manifest.json` already exists with 16+ entries, keep it and only fill missing image files; otherwise overwrite it with the 16 fresh entries.

- [x] **Step 4: Copy local assets**

- Logo: `cp Livewallspace/Livewallspace/Assets.xcassets/AppIcon.appiconset/icon_512x512.png website/assets/logo.png`
- Screens: `cp Livewallspace/Livewallspace/images/explore_screen_1.png website/assets/screens/explore.png`, same for `home_screen_1.png` → `home.png`, `library_screen_1.png` → `library.png`
- Demo video: `cp "$HOME/Library/Application Support/Livewallspace/Downloads/gugugaga-x-doro-moewalls-com.mp4" website/assets/sample-video.mp4`

- [x] **Step 5: Generate video poster frame**

Run: `ffmpeg -y -ss 2 -i website/assets/sample-video.mp4 -frames:v 1 -vf scale=1280:-2 -q:v 3 website/assets/sample-video-poster.jpg`
Expected: poster jpg exists, ~50–300 KB.

- [x] **Step 6: Verify all assets**

Run and check all assertions pass:
- `python3 -c "import json; m=json.load(open('website/assets/samples/manifest.json')); assert len(m)==16 and len({e['url'] for e in m})==16 and all(e['img'] and e['title'] and e['category'] for e in m); print('manifest OK')"` → `manifest OK`
- Every `img` file exists and is >10 KB: `python3 -c "import json,os; m=json.load(open('website/assets/samples/manifest.json')); missing=[e['img'] for e in m if not os.path.getsize('website/assets/samples/'+e['img'])>10000]; assert not missing, missing; print('images OK')"` → `images OK`
- No hotlinked images: `grep -c '"img": "http' website/assets/samples/manifest.json` → `0`
- Video size 7–9 MB and duration >5 s: `ls -l website/assets/sample-video.mp4` (7.5M–9M) and `ffprobe -v error -show_entries format=duration -of csv=p=0 website/assets/sample-video.mp4` (>5)
- logo.png + 3 screens + poster exist: `ls website/assets/logo.png website/assets/screens/*.png website/assets/sample-video-poster.jpg`

- [x] **Step 7: Report**

Report: file list with sizes, manifest entry count, first 3 manifest entries. Do not touch `index.html`/`styles.css`/`main.js`.

---

### Task 2: Landing page build (subagent A)

**Files:**
- Create: `website/index.html`, `website/styles.css`, `website/main.js`

**Interfaces:**
- Consumes: `assets/samples/manifest.json` (Task 1 schema above) fetched at runtime; `assets/logo.png`, `assets/sample-video.mp4`, `assets/sample-video-poster.jpg`, `assets/screens/*.png`.
- Produces: a page with section ids `#hero`, `#demo`, `#wallpapers`, `#features`, `#pricing`, `#faq`; `const DOWNLOAD_URL` in `main.js`.

- [x] **Step 1: Write `website/index.html`**

Sections top-to-bottom (exact ids): sticky nav (logo `assets/logo.png` + "Livewallspace", anchors to each section, Download button `class="download-btn"`); `#hero` (headline "Live wallpapers for Mac — free forever.", subhead: native Swift, live MoeWalls library, no login, no ads; buttons: Download `class="download-btn"` + "Watch demo" anchor to `#demo`); `#demo` (video `muted loop autoplay playsinline preload="metadata"`, `src="assets/sample-video.mp4"`, `poster="assets/sample-video-poster.jpg"`, caption "Sample video from MoeWalls.com"); `#wallpapers` (grid container `#wallpaper-grid` + the verbatim credit line from Global Constraints); `#features` (7 cards: Native Swift; 10,000+ MoeWalls library with live feed; Import your own MP4/MOV; Lock screen support; Battery-aware playback; Multi-display; No login, no ads — copy grounded in real app behavior, no invented features); a "See it in action" screenshot strip under features showing `assets/screens/explore.png`, `home.png`, `library.png` in one row (wraps on mobile); `#pricing` (single card: "Free", "$0", checklist: unlimited MoeWalls browsing, unlimited local video imports, lock screen, multi-display, all updates; line: "No Pro tier. No subscription. No login."); `#faq` (5 questions: really free? / battery drain? / macOS versions? / own videos? / account needed? — answers must match app reality); final CTA (repeat Download `class="download-btn"` + chips "No login required / No subscription / Free forever"); footer (line: "All sample wallpapers and the demo video are from MoeWalls.com. Artwork and video remain the property of their respective owners." + placeholder links `#` with `title="coming soon"`: GitHub, Terms, Privacy).
All `src`/`href` relative (no leading `/`), `lang="en"`, viewport meta, `rel="icon"` to `assets/logo.png`. No external CSS/JS/font links.

- [x] **Step 2: Write `website/styles.css`**

CSS custom properties for palette (near-black background, indigo/blue accent, muted grays); system font stack; fluid type via `clamp()`; sticky nav; glassy cards (subtle border + blur-free dark surface); gallery grid `grid-template-columns: repeat(auto-fill, minmax(220px, 1fr))`; cards with `loading="lazy"` images, title, category chip; `.download-btn` primary style; `.reveal` fade-in class; responsive breakpoints — must fit 390 px without horizontal scroll (test mentally: no fixed widths >100vw, images `max-width:100%`).

- [x] **Step 3: Write `website/main.js`**

- `const DOWNLOAD_URL = "https://github.com/d22cs051/LiveWallspace/releases";` at top; applied to every `.download-btn`.
- Fetch `assets/samples/manifest.json`; on success render cards into `#wallpaper-grid`: `<a href="{url}" target="_blank" rel="noopener">` containing `<img loading="lazy" src="assets/samples/{img}">`, title, category chip.
- On fetch/parse failure: `#wallpaper-grid` shows exactly `Sample wallpapers will appear here soon.` — no uncaught error (wrap in try/catch).
- Smooth-scroll for nav anchors; `IntersectionObserver` toggles `.visible` on `.reveal` elements (progressive enhancement — content is visible without JS).

- [x] **Step 4: Fixture manifest (only if needed)**

If `assets/samples/manifest.json` is missing or has <16 entries: create a 2-entry fixture with `img: "00a.png"` / `"00b.png"` (copy two screenshots from `Livewallspace/Livewallspace/images/` into `assets/samples/` as those files) and plausible title/category values, plus their real moewalls.com URLs. If it already has ≥16 entries, leave it alone.

- [x] **Step 5: Verify structure**

Run: `cd website && python3 -m http.server 8901 & sleep 1`
- `curl -s localhost:8901/ | grep -c 'id="hero"\|id="demo"\|id="wallpapers"\|id="features"\|id="pricing"\|id="faq"'` → ≥ 6
- `curl -s localhost:8901/ | grep -c 'Sample wallpapers from MoeWalls.com — browse the full 10,000+ collection in-app'` → 1
- `curl -s localhost:8901/ | grep -c '\$0'` → ≥ 1
- `curl -s localhost:8901/main.js | grep -c 'const DOWNLOAD_URL'` → 1
- `curl -s -o /dev/null -w '%{http_code}' localhost:8901/styles.css` → 200
Stop the server after.

- [x] **Step 6: Verify fallback (Review Focus #1)**

Move `assets/samples/manifest.json` aside, reload the page logic: `curl -s localhost:8901/` still returns the full page, and `main.js` contains the exact fallback string `Sample wallpapers will appear here soon.` (grep). Restore the manifest.

- [x] **Step 7: Verify relative URLs (Review Focus #2)**

Run: `grep -E 'src="/|href="/' website/index.html | grep -v 'href="//"'` → no output (empty). Report files created.

---

### Task 3: Integration + verification + open in browser (lead)

**Files:** none created (verification only; may delete fixture files).

- [x] **Step 1: Reconcile assets**

Confirm `manifest.json` has exactly 16 entries (Task 1 wins). Delete fixture files `assets/samples/00a.png`, `00b.png` if present and no longer referenced.

- [x] **Step 2: Serve and check every asset**

Run: `cd website && python3 -m http.server 8902 &`
Extract every `src`/`href` from `index.html` + manifest `img` paths, `curl -o /dev/null -w '%{http_code}\n'` each — all must be 200 (post URLs in cards are external; skip `https://`).

- [x] **Step 3: Verify fallback live (Review Focus #1)**

Rename `manifest.json` temporarily, open `localhost:8902` (or fetch + evaluate), confirm the exact fallback string renders and the rest of the page is intact; restore.

- [x] **Step 4: Responsive check (Review Focus #5)**

Open the page at 390 px and ~1440 px widths; confirm no horizontal scroll, nav wraps, gallery reflows.

- [x] **Step 5: Content checks**

Pricing shows Free / $0; gallery credit line verbatim; footer ownership line present; video plays (8.1 MB file); download buttons all resolve to the single `DOWNLOAD_URL`.

- [x] **Step 6: Open for the user**

Run: `open http://localhost:8902` (keep the server running) and report the URL + what to look at. Propose the initial git commit.
