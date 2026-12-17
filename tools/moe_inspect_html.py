#!/usr/bin/env python3
import json
import re
import ssl
import urllib.request

ssl._create_default_https_context = ssl._create_unverified_context

UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36"

def http_get(url, timeout=45):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as res:
        return res.read()

# Get latest posts
api = "https://moewalls.com/wp-json/wp/v2/posts?page=1&per_page=3&_embed=1"
posts_data = json.loads(http_get(api))

for p in posts_data:
    if "live-wallpaper" not in p["link"]:
        continue
    
    post_url = p["link"]
    title = p["title"]["rendered"]
    print(f"\n{'='*60}")
    print(f"Post: {title}")
    print(f"URL: {post_url}")
    print(f"{'='*60}")
    
    html = http_get(post_url).decode("utf-8", "ignore")
    
    # Find all download-related buttons/anchors
    print("\n[Looking for download buttons...]")
    
    # Look for lcc-wall
    lcc_walls = re.findall(r'(?is)<a[^>]*class="[^"]*lcc-wall[^"]*"[^>]*>', html)
    print(f"\nFound {len(lcc_walls)} lcc-wall anchor(s)")
    for i, anchor in enumerate(lcc_walls):
        print(f"\n  Anchor {i}:")
        print(f"  {anchor[:150]}...")
        data_url = re.search(r'data-url="([^"]+)"', anchor)
        if data_url:
            token = data_url.group(1)
            print(f"  Token: {token[:80]}")
    
    # Look for other download buttons
    download_buttons = re.findall(r'(?is)<a[^>]*(?:href|data-url|onclick)[^>]*[^>]*>', html)
    print(f"\nFound {len(download_buttons)} potential download buttons")
    
    # Check for video meta tags
    print("\n[Checking page metadata...]")
    og_video = re.search(r'property=["\']og:video["\'] content=["\']([^"\']+)["\']', html)
    if og_video:
        print(f"og:video: {og_video.group(1)}")
    
    # Extract JS code that might contain tokens
    print("\n[Checking for JS object with URLs...]")
    script_contents = re.findall(r'<script[^>]*type="text/javascript"[^>]*>(.*?)</script>', html, re.DOTALL)
    for script in script_contents[:2]:
        if "download" in script.lower() or "video" in script.lower():
            print(f"Script snippet: {script[:200]}...")
    
    break  # Only test first wallpaper post
