#!/usr/bin/env python3
"""
Diagnose MoeWalls token extraction and download issues.
Tests multiple tokens from the same post to identify which one downloads video vs thumbnail.
"""
import json
import re
import ssl
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Optional, Dict, List, Tuple

ssl._create_default_https_context = ssl._create_unverified_context

UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36"
BASE_HEADERS = {
    "User-Agent": UA,
    "Accept": "*/*",
    "Accept-Language": "en-US,en;q=0.9",
}


def http_get(url: str, data: Optional[bytes] = None, extra_headers: Optional[Dict[str, str]] = None, timeout: int = 45):
    headers = dict(BASE_HEADERS)
    if extra_headers:
        headers.update(extra_headers)
    req = urllib.request.Request(url, data=data, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as res:
        return res.getcode(), dict(res.getheaders()), res.read()


def extract_all_lcc_wall_tokens(html: str) -> List[Tuple[str, str]]:
    """
    Extract ALL lcc-wall anchor tokens (both data-url and data-download).
    Returns list of (token, attribute_name) tuples.
    """
    tokens = []
    
    # Find all lcc-wall anchors
    anchors = re.findall(
        r'(?is)<a[^>]*class="[^"]*lcc-wall[^"]*"[^>]*>',
        html
    )
    
    print(f"[DIAGNOSE] Found {len(anchors)} lcc-wall anchor(s)")
    
    for idx, anchor in enumerate(anchors):
        print(f"\n[ANCHOR {idx}]")
        print(f"  HTML: {anchor[:120]}...")
        
        # Try data-url
        match = re.search(r'(?i)data-url\s*=\s*"([^"]+)"', anchor)
        if match:
            token = match.group(1).strip()
            tokens.append((token, "data-url"))
            print(f"  ✓ data-url: {token[:60]}...")
        
        # Try data-download
        match = re.search(r'(?i)data-download\s*=\s*"([^"]+)"', anchor)
        if match:
            token = match.group(1).strip()
            tokens.append((token, "data-download"))
            print(f"  ✓ data-download: {token[:60]}...")
    
    return tokens


def is_video_file(data: bytes) -> Tuple[bool, str]:
    """Check if data is a video by examining signature and size."""
    size_mb = len(data) / (1024 * 1024)
    
    # MP4 signature
    if len(data) >= 8 and data[4:8] == b"ftyp":
        return True, f"MP4 (size: {size_mb:.2f}MB)"
    
    # WebM signature
    if len(data) >= 4 and data[0:4] == b"\x1aE\xdf\xa3":
        return True, f"WebM (size: {size_mb:.2f}MB)"
    
    # JPEG signature (thumbnail)
    if len(data) >= 2 and data[0:2] == b"\xff\xd8":
        return False, f"JPEG image/thumbnail (size: {size_mb:.2f}MB)"
    
    # PNG signature
    if len(data) >= 8 and data[0:8] == b"\x89PNG\r\n\x1a\n":
        return False, f"PNG image/thumbnail (size: {size_mb:.2f}MB)"
    
    return False, f"Unknown file type (size: {size_mb:.2f}MB, sig: {data[:16]!r})"


def test_post(post_url: str):
    """Test a single MoeWalls post for all token/download combinations."""
    print(f"\n{'='*80}")
    print(f"Testing: {post_url}")
    print(f"{'='*80}")
    
    try:
        _, _, html_bytes = http_get(post_url)
        html = html_bytes.decode("utf-8", "ignore")
        
        # Extract all tokens
        tokens = extract_all_lcc_wall_tokens(html)
        
        if not tokens:
            print("[ERROR] No lcc-wall tokens found!")
            return
        
        print(f"\nTesting {len(tokens)} token(s) with go.moewalls.com...")
        
        # Test each token
        for token_text, attr_name in tokens:
            print(f"\n[TOKEN] {attr_name}: {token_text[:40]}...")
            
            go_url = f"https://go.moewalls.com/download.php?video={token_text}"
            print(f"  URL: {go_url}")
            
            try:
                status, headers, data = http_get(
                    go_url,
                    extra_headers={
                        "Referer": post_url,
                        "Origin": "https://moewalls.com",
                    },
                    timeout=75,
                )
                
                content_type = headers.get("content-type", "unknown")
                is_video, file_type = is_video_file(data)
                
                print(f"  Status: {status}")
                print(f"  Content-Type: {content_type}")
                print(f"  File Type: {file_type}")
                
                if is_video:
                    print(f"  ✅ THIS IS A VIDEO - Use this token!")
                else:
                    print(f"  ❌ This is NOT a video (likely thumbnail)")
                
                # Save sample
                out_dir = Path("/Users/tron/IIT-J/LiveWallspace/tools/moe_diagnostic_samples")
                out_dir.mkdir(parents=True, exist_ok=True)
                
                file_ext = "mp4" if is_video else "jpg"
                safe_token = token_text[:20].replace("/", "_").replace("%", "_")
                sample_path = out_dir / f"sample_{attr_name}_{safe_token}.{file_ext}"
                sample_path.write_bytes(data)
                print(f"  Saved: {sample_path.name}")
                
            except Exception as ex:
                print(f"  ❌ ERROR: {type(ex).__name__}: {ex}")
    
    except Exception as ex:
        print(f"[ERROR] Failed to test post: {type(ex).__name__}: {ex}")


def main():
    # Test a few recent MoeWalls posts
    print("[DIAGNOSE] MoeWalls Token & Download Verification")
    print("[DIAGNOSE] This will test all lcc-wall tokens on each post")
    print("[DIAGNOSE] and save samples to verify which token downloads video vs thumbnail\n")
    
    # Get recent posts
    api = "https://moewalls.com/wp-json/wp/v2/posts?page=1&per_page=6&_embed=1"
    code, _, body = http_get(api)
    print(f"[API] Fetched posts (status={code})")
    
    posts = json.loads(body.decode("utf-8", "ignore"))
    wall_posts = []
    for p in posts:
        link = p.get("link", "")
        if "live-wallpaper" in link:
            wall_posts.append(link)
    
    print(f"[API] Found {len(wall_posts)} wallpaper posts\n")
    
    # Test first 3 posts
    for post_url in wall_posts[:3]:
        test_post(post_url)
    
    print(f"\n{'='*80}")
    print("[DIAGNOSE] Complete. Check samples/ folder to see video vs thumbnail downloads.")
    print("[DIAGNOSE] Samples show which token downloads actual video.")
    print(f"{'='*80}\n")


if __name__ == "__main__":
    main()
