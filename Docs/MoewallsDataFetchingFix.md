# MoeWalls Data Fetching — Root Cause & Fix Plan

## Symptom
Explore tab shows no wallpapers; status message reads
"Unexpected response while communicating with MoeWalls." (MoewallsError.badResponse)

## Root cause (verified live on 2026-11-07)
`MoewallsService.fetchLatestPosts` depends on the WordPress REST route
`GET https://moewalls.com/wp-json/wp/v2/posts`.

MoeWalls now blocks that route with:

    403 {"code":"rest_forbidden","message":"Access to REST API requests is restricted","data":{"status":403}}

Evidence:
- `wp/v2/posts`, `wp/v2/posts/{id}`, `wp/v2/media`, `wp/v2/users` -> 403 (all browser UAs,
  with/without Origin header, with/without cookies)
- `wp/v2/pages`, `wp/v2/categories`, `wp/v2/types`, `/wp-json/` root -> 200 (per-route block,
  i.e. an anti-scraping plugin, not Cloudflare: browser UAs pass CF and reach WordPress)
- Non-browser UAs get a Cloudflare 303 JS challenge (app uses Chrome UA, so it reaches WP)

`fetchData` throws `badResponse` on the 403 -> feed list is always empty.

## Second bug found during verification (import flow)
The raw download pipeline (page HTML -> `moe-download` data-url token ->
go.moewalls.com/download.php) works at the HTTP level, but the Swift
`downloadWallpaperVideo` path rejected a valid 104 MB MP4 because of a filename
heuristic: the destination name is taken from the server's Content-Disposition
(`dark-goth-girl-moewalls-com.mp4` — slug-derived, sometimes truncated), then the
code required it to contain the FULL sanitized post title
(`dark-goth-girl-live-wallpaper`) and threw `invalidDownloadedContent` otherwise.
The token loop swallowed that error, so the user saw the misleading
`noDownloadToken("no valid video download token found on page")`.

## Working alternative sources (verified)
1. Posts page HTML: `https://moewalls.com/` (posts page) + `https://moewalls.com/page/N/`
   - 16 posts per page, 629 pages, page beyond last one -> 404
   - Each `<article class="entry-tpl-grid ...">` block contains:
     * entry-title anchor: href + post title (rel="bookmark")
     * featured image: <img src="...-364x205.jpg" srcset="... 364w, ... 728w, ... 1920w">
     * category anchor: class="entry-category ..." > "Anime" <
2. `GET /wp-json/wordpress-popular-posts/v1/popular-posts` -> 200, 10 popular posts
   (id, link, title.rendered, slug; no thumbnail URL). `count` param is ignored.

## Fix
In `MoewallsService.swift` (the file in Package.swift's sources list; the _Clean and
nested Livewallspace/Livewallspace copies are not compiled):

1. New strategy chain in `fetchLatestPosts`:
   a. Parse posts page HTML (primary; all pages)
   b. WPP popular-posts API (page 1 only; thumbnails nil -> gradient placeholder)
   c. Legacy `wp/v2/posts` REST (page 1 only, in case the block is lifted)
2. HTML 404 (beyond last page) -> empty result -> existing `noPostsFound` path.
3. `ExploreViewModel.loadNextFeedPage`: treat `noPostsFound` as "No more wallpapers
   available." (same UX the old API gave when it returned an empty array for out-of-range
   pages; now out-of-range pages 404).
4. Import flow: filename check now accepts any of {full sanitized title, full sanitized
   slug, first 3 slug words} as the file identity (server names files slug-derived,
   sometimes truncated), and a mismatch is a warning instead of a hard failure — the
   payload already passed MIME + video-signature validation and the token came from the
   post's own page.
5. `downloadWallpaperVideo`: when tokens were found but every attempt failed, the final
   error includes the last attempt's failure reason instead of claiming no token was found.

Thumbnail selection: from srcset pick the smallest width >= 728, else the largest, else src.

## Pre-existing build errors fixed along the way
- `MoewallsService.swift`: `data[0:2]` -> `data.subdata(in: 0..<2)` (invalid subscript).
- `Package.swift`: `CachedRemoteImage.swift` was missing from the explicit `sources:`
  array -> "cannot find 'CachedRemoteImage' in scope" in HomeView/ExploreView.
- `AppDelegate`: added `@MainActor` (all callbacks — menu, timers, NSWorkspace
  observers — are already main-thread); the 30 s low-battery timer closure is wrapped
  in `MainActor.assumeIsolated`.

## Verification (2026-11-08, live)
- `swift build` on the package: Build complete.
- Scratch SPM harness (temp dir) compiling the real MoewallsService.swift — ALL PASS:
  * `fetchLatestPosts(page: 1)` -> 16 posts, titles/categories/thumbnails populated
    (16/16 thumbnails, e.g. `dark-goth-girl-thumb-728x410.jpg`), unique ids
  * `fetchLatestPosts(page: 2)` -> 16 posts, no overlap with page 1
  * `fetchLatestPosts(page: 700)` -> throws noPostsFound
  * `downloadWallpaperVideo(from: posts.first)` -> 104,150,791-byte MP4 saved to
    ~/Library/Application Support/Livewallspace/Downloads/

## Not changed
- Nested `Livewallspace/Livewallspace.xcodeproj` copy (secondary build path): its
  `MoewallsService.swift` still has the old REST-only feed fetch and will need the same
  changes if that project is used.
- `MoewallsService_Clean.swift` (not compiled; duplicate type names).
