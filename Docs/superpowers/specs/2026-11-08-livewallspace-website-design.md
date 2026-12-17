# LiveWallspace Website — Design Spec

Date: 2026-11-08
Status: Approved in conversation (single landing page, static, $0 pricing, MoeWalls samples with credit)
Companion plan: Docs/superpowers/plans/2026-11-08-livewallspace-website-plan.md

## Purpose

Marketing landing page for the LiveWallspace macOS app, structured like wallspace.app's homepage. Lives in the `website/` subdirectory of the repo. Goal: someone who visits understands what the app is, sees real wallpapers and a real demo video, knows it's 100% free, and can download it.

## Confirmed decisions

| Decision | Value |
|---|---|
| Scope | Single landing page (`website/index.html`) — no /pricing, /blog, /wallpapers subpages |
| Tech | Static HTML/CSS/JS. No build step, no dependencies, no external fonts/CDNs (system font stack) |
| Pricing | Free, $0. Single pricing card, "no Pro tier, no subscription" |
| Samples | ~16 MoeWalls.com thumbnails (728 px) + 1 MoeWalls demo video (8.1 MB `gugugaga-x-doro`), all credited visibly |
| MoeWalls credit (exact wording, gallery) | "Sample wallpapers from MoeWalls.com — browse the full 10,000+ collection in-app." |
| Download button | Placeholder URL, defined in exactly one place: `const DOWNLOAD_URL` at top of `main.js` |
| Branding | App name "Livewallspace", logo = app icon (from Assets.xcassets 512 png), dark theme matching app |
| Hosting | Any static host (GitHub Pages/Netlify); site must work from `file://` and from any root path (relative URLs only) |

## Page structure (top to bottom)

1. **Sticky nav** — icon + "Livewallspace", anchor links (Features, Wallpapers, Pricing, FAQ), Download button.
2. **Hero** — headline: "Live wallpapers for Mac — free forever." Subhead: native Swift, sourced live from MoeWalls, no login, no ads. CTAs: Download for macOS (placeholder URL) + "Watch demo" (scrolls to demo).
3. **Demo** — muted autoplay looping `<video>` of the MoeWalls sample (with poster frame), caption: "Sample video from MoeWalls.com."
4. **Wallpaper gallery** — responsive grid of 16 MoeWalls thumbnails, each card shows image + title + category chip. Credit line directly above/below the grid (exact wording above). Links to moewalls.com.
5. **Features** (6 cards) — Native Swift; 10,000+ MoeWalls library with live feed; Import your own MP4/MOV; Lock screen support; Battery-aware (pauses playback on battery); Multi-display; No login, no ads. (Copy to be grounded in what the app actually does.)
6. **Pricing** — one card: "Free — $0". Checklist: unlimited browsing of MoeWalls feed, unlimited local video imports, lock screen, multi-display, all updates. Footer line: "No Pro tier. No subscription. No login."
7. **FAQ** — 5 Q&As: Is it really free? Will it drain my battery? What macOS versions? Can I use my own videos? Do I need an account?
8. **Final CTA** — repeat Download button + "No login required / No subscription / Free forever" chips.
9. **Footer** — "All sample wallpapers and the demo video are from MoeWalls.com. Artwork and video remain the property of their respective owners." + placeholder links (GitHub, Terms, Privacy — `#` anchors with `title="coming soon"`).

## Assets (all copied into `website/assets/`)

| Asset | Source | Destination |
|---|---|---|
| Logo | `Livewallspace/Livewallspace/Assets.xcassets/AppIcon.appiconset/icon_512x512.png` | `assets/logo.png` |
| Demo video | `~/Library/Application Support/Livewallspace/Downloads/gugugaga-x-doro-moewalls-com.mp4` (8.1 MB) | `assets/sample-video.mp4` |
| Demo poster | Generated from video frame (or a MoeWalls thumbnail) | `assets/sample-video-poster.jpg` |
| 16 gallery thumbnails | Fetched from moewalls.com listing pages (728 px srcset entries) | `assets/samples/01.jpg … 16.jpg` |
| App screenshots (2–3, for "see it in action" strip under features if space permits; optional) | `Livewallspace/Livewallspace/images/{explore_screen_1,home_screen_1,library_screen_1}.png` | `assets/screens/` |

Gallery data manifest: `assets/samples/manifest.json` — `[{ "img": "01.jpg", "title": "...", "category": "Anime", "url": "https://moewalls.com/..." }]`. `main.js` renders the grid from the manifest (keeps HTML lean, one place to edit samples).

## Technical notes

- `styles.css`: CSS custom properties for the palette (dark, matching app: near-black bg, blue/indigo accent), fluid type, `clamp()`, `auto-fill minmax()` grid. No framework.
- `main.js`: renders gallery from manifest.json; smooth-scroll nav; IntersectionObserver fade-in (progressive enhancement — page fully works with JS off except gallery); all external URLs relative.
- Mobile-first responsive; tested at 390 px and 1440 px widths.
- Video: `muted loop autoplay playsinline` + `preload="metadata"`; poster set.

## Multi-agent task split (execution)

- **Agent A (page build)**: `index.html`, `styles.css`, `main.js` per this spec. Reads the manifest at `assets/samples/manifest.json` at runtime (tolerate it not existing yet during build).
- **Agent B (MoeWalls assets)**: fetch 16 distinct posts from moewalls.com listing pages (parse `<article>` title/category + 728 px srcset image, browser UA), download thumbnails to `website/assets/samples/`, write `manifest.json`, copy logo/screens/demo video into `website/assets/`.
- **Integration + verification (lead)**: run `python3 -m http.server` in `website/`, check: all sections render, 16/16 images load, video plays, no 404s in console, responsive at 2 widths, then open in the user's default browser.

## Verification checklist

1. `python3 -m http.server` serves the page; all asset URLs 200.
2. 16/16 gallery images visible with titles + categories; MoeWalls credit line present.
3. Demo video plays (8 MB file, not 100 MB).
4. Pricing shows Free / $0.
5. No horizontal scroll at 390 px; nav collapses or wraps cleanly.
6. Download button href resolves to the single `DOWNLOAD_URL` constant.
7. Page opens in the default browser for the user.
