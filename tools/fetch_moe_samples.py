#!/usr/bin/env python3
"""Fetch 16 sample wallpapers from moewalls.com into archive/website-v1/assets/samples/
(the archived v1 site — retargeted after the move; kept for provenance and regeneration).

Downloads the 728w listing thumbnail for 16 posts as 01.jpg..16.jpg and
writes manifest.json:

    [{"img": "01.jpg", "title": "...", "category": "...",
      "url": "https://moewalls.com/<slug>/"}, ...]

Python 3 stdlib only. The site 403s non-browser clients, so every request
uses a browser User-Agent plus an Origin header.

Concurrency rule: if manifest.json already exists and parses to an array
with >= 16 entries (another agent may have written it in parallel), keep
it as-is and only download the image files it references that are missing.
Otherwise overwrite it with 16 fresh entries.
"""

import html as html_mod
import json
import os
import re
import sys
import urllib.request

COUNT = 16
TIMEOUT = 30
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAMPLES_DIR = os.path.join(ROOT, "archive", "website-v1", "assets", "samples")
MANIFEST = os.path.join(SAMPLES_DIR, "manifest.json")

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36"
    ),
    "Origin": "https://moewalls.com",
    "Referer": "https://moewalls.com/",
}

ARTICLE_RE = re.compile(r"<article\b.*?</article>", re.S)
# A start tag: name + attribute region (quoted strings or non-> characters).
TAG_RE = re.compile(r"<([a-zA-Z][a-zA-Z0-9]*)((?:\"[^\"]*\"|'[^']*'|[^>\"'])*)>")
ATTR_RE = re.compile(
    r"([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*"
    r"(\"([^\"]*)\"|'([^']*)'|([^\s\"'=<>`]+)))?"
)
CATEGORY_RE = re.compile(
    r"<a\b[^>]*class=\"[^\"]*entry-category[^\"]*\"[^>]*>(.*?)</a>", re.S
)
SRCSET_ENTRY_RE = re.compile(r"^\s*(\S+)\s+(\d+)w\s*$")


def http_get(url):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
        return resp.read()


def fetch_page(n):
    url = "https://moewalls.com/" if n == 1 else "https://moewalls.com/page/%d/" % n
    print("Fetching %s" % url)
    return http_get(url).decode("utf-8", "replace")


def parse_attrs(region):
    attrs = {}
    for m in ATTR_RE.finditer(region):
        value = m.group(3)
        if value is None:
            value = m.group(4)
        if value is None:
            value = m.group(5) if m.group(5) is not None else ""
        attrs[m.group(1).lower()] = html_mod.unescape(value)
    return attrs


def find_title_link(article):
    """Return (url, title) from the title anchor (has both title + href)."""
    for m in TAG_RE.finditer(article):
        if m.group(1).lower() != "a":
            continue
        attrs = parse_attrs(m.group(2))
        href = attrs.get("href", "")
        title = attrs.get("title", "")
        if (
            href.startswith("https://moewalls.com/")
            and "/category/" not in href
            and "/resolution/" not in href
            and title
        ):
            return href, title
    return None


def find_category(article):
    m = CATEGORY_RE.search(article)
    if not m:
        return ""
    text = re.sub(r"<[^>]+>", "", m.group(1))
    return html_mod.unescape(text).strip()


def pick_thumbnail(article):
    """728w srcset entry; fallback largest width; fallback plain src."""
    for m in TAG_RE.finditer(article):
        if m.group(1).lower() != "img":
            continue
        attrs = parse_attrs(m.group(2))
        largest = None  # (width, url)
        for entry in (attrs.get("srcset") or "").split(","):
            em = SRCSET_ENTRY_RE.match(entry)
            if not em:
                continue
            url, width = em.group(1), int(em.group(2))
            if width == 728:
                return url
            if largest is None or width > largest[0]:
                largest = (width, url)
        if largest:
            return largest[1]
        return attrs.get("src") or None
    return None


def extract_posts(page_html):
    """Yield (url, title, category, thumbnail_url) per article, in order."""
    posts = []
    for article in ARTICLE_RE.findall(page_html):
        tl = find_title_link(article)
        if not tl:
            continue
        url, title = tl
        category = find_category(article)
        thumb = pick_thumbnail(article)
        posts.append((url, title, category, thumb))
    return posts


def dedupe(posts):
    seen = set()
    unique = []
    for post in posts:
        if post[0] not in seen:
            seen.add(post[0])
            unique.append(post)
    return unique


def download(url, path):
    data = http_get(url)
    if not data:
        raise RuntimeError("empty response for %s" % url)
    with open(path, "wb") as f:
        f.write(data)
    print("  %s: %d bytes" % (os.path.basename(path), len(data)))


def load_existing_manifest():
    if not os.path.exists(MANIFEST):
        return None
    try:
        with open(MANIFEST, encoding="utf-8") as f:
            data = json.load(f)
    except (ValueError, OSError):
        return None
    if isinstance(data, list) and len(data) >= COUNT and all(
        isinstance(e, dict) for e in data
    ):
        return data
    return None


def main():
    os.makedirs(SAMPLES_DIR, exist_ok=True)

    pages = [fetch_page(1)]
    posts = extract_posts(pages[0])
    if len(posts) < COUNT:
        pages.append(fetch_page(2))
        posts.extend(extract_posts(pages[1]))
    posts = dedupe(posts)
    if len(posts) < COUNT:
        print(
            "ERROR: only %d unique posts found, need %d" % (len(posts), COUNT),
            file=sys.stderr,
        )
        return 1
    print("Found %d unique posts." % len(posts))

    # url -> thumbnail_url for everything seen so far
    thumb_map = {p[0]: p[3] for p in posts if p[3]}

    def lookup_thumb(url):
        if url in thumb_map:
            return thumb_map[url]
        # Post not on the pages fetched yet (keep-existing-manifest mode):
        # try a few more listing pages.
        for n in range(len(pages) + 1, len(pages) + 4):
            page = fetch_page(n)
            posts_here = dedupe(extract_posts(page))
            if any(p[0] == url for p in posts_here):
                thumb_map.update({p[0]: p[3] for p in posts_here if p[3]})
                if url in thumb_map:
                    return thumb_map[url]
                break
        return thumb_map.get(url)

    existing = load_existing_manifest()
    if existing is not None:
        print(
            "Keeping existing manifest (%d entries); filling missing images."
            % len(existing)
        )
        problems = 0
        for entry in existing:
            img_path = os.path.join(SAMPLES_DIR, entry.get("img", ""))
            if os.path.exists(img_path) and os.path.getsize(img_path) > 0:
                continue
            thumb = lookup_thumb(entry.get("url", ""))
            if thumb:
                print("Missing image, downloading: %s" % entry.get("img"))
                download(thumb, img_path)
            else:
                print(
                    "WARNING: no thumbnail found for %s (%s)"
                    % (entry.get("url"), entry.get("img")),
                    file=sys.stderr,
                )
                problems += 1
        return 1 if problems else 0

    # Fresh manifest: write 16 entries and download all images.
    entries = []
    for i, (url, title, category, thumb) in enumerate(posts[:COUNT], start=1):
        img_name = "%02d.jpg" % i
        entries.append({"img": img_name, "title": title, "category": category, "url": url})
        if thumb:
            download(thumb, os.path.join(SAMPLES_DIR, img_name))
        else:
            print("WARNING: no thumbnail for %s (%s)" % (url, img_name), file=sys.stderr)

    with open(MANIFEST, "w", encoding="utf-8") as f:
        json.dump(entries, f, indent=2, ensure_ascii=False)
        f.write("\n")
    print("Wrote %s with %d entries." % (MANIFEST, len(entries)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
