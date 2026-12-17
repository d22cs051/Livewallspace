import json
import re
import ssl
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Optional, Dict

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


def extract_lcc_wall_token(html: str) -> Optional[str]:
    # Match anchor tags that include lcc-wall class and pull data-url/data-download.
    anchors = re.findall(r'(?is)<a[^>]*class="[^"]*lcc-wall[^"]*"[^>]*>', html)
    for anchor in anchors:
        token_match = re.search(r'(?i)data-url\s*=\s*"([^"]+)"', anchor)
        if not token_match:
            token_match = re.search(r'(?i)data-download\s*=\s*"([^"]+)"', anchor)
        if not token_match:
            continue

        token = token_match.group(1).strip()
        lowered = token.lower()
        if lowered.startswith("http://") or lowered.startswith("https://"):
            continue
        if "facebook.com" in lowered or "twitter.com" in lowered or "sharer" in lowered:
            continue
        if len(token) < 8:
            continue
        return token
    return None


def is_mp4_or_video(content_type: str, data: bytes) -> bool:
    if content_type.lower().startswith("video/"):
        return True
    if len(data) >= 8 and data[4:8] == b"ftyp":
        return True
    return False


def main():
    out_dir = Path("/Users/tron/IIT-J/LiveWallspace/tools/moe_download_samples")
    out_dir.mkdir(parents=True, exist_ok=True)

    api = "https://moewalls.com/wp-json/wp/v2/posts?page=1&per_page=10&_embed=1"
    code, _, body = http_get(api)
    print(f"API status={code}, bytes={len(body)}")
    posts = json.loads(body.decode("utf-8", "ignore"))

    wall_posts = []
    for p in posts:
        link = p.get("link", "")
        if "live-wallpaper" in link:
            wall_posts.append((str(p.get("id")), link))

    print(f"Wallpaper posts found={len(wall_posts)}")

    ok = 0
    checked = 0
    for post_id, link in wall_posts[:6]:
        checked += 1
        print(f"\n[{checked}] {link}")
        try:
            _, _, html_bytes = http_get(link)
            html = html_bytes.decode("utf-8", "ignore")

            token = extract_lcc_wall_token(html)
            print(f"token_found={bool(token)}")
            if not token:
                continue

            go_url = f"https://go.moewalls.com/download.php?video={token}"
            status, headers, data = http_get(
                go_url,
                extra_headers={
                    "Referer": link,
                    "Origin": "https://moewalls.com",
                },
                timeout=75,
            )
            content_type = headers.get("Content-Type", "")
            print(f"download_status={status}, content_type={content_type}")
            print(f"signature={data[:16]!r}")

            if is_mp4_or_video(content_type, data):
                ok += 1
                sample_path = out_dir / f"sample_{post_id}.mp4"
                sample_path.write_bytes(data)
                print(f"DOWNLOAD_OK -> {sample_path}")
            else:
                print("NOT_VIDEO")
        except Exception as ex:
            print(f"ERROR: {type(ex).__name__}: {ex}")

    print(f"\nRESULT: {ok}/{checked} downloaded as video")


if __name__ == "__main__":
    main()
