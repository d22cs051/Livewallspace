import json
import re
import ssl
import urllib.parse
import urllib.request

ssl._create_default_https_context = ssl._create_unverified_context
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36"
BASE_HEADERS = {
    "User-Agent": UA,
    "Accept": "*/*",
    "Accept-Language": "en-US,en;q=0.9",
}


def get(url, data=None, extra=None, timeout=40):
    headers = dict(BASE_HEADERS)
    if extra:
        headers.update(extra)
    req = urllib.request.Request(url, data=data, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as res:
        return res.getcode(), dict(res.getheaders()), res.read()


def main():
    api = "https://moewalls.com/wp-json/wp/v2/posts?page=1&per_page=6&_embed=1"
    code, _, body = get(api)
    print("API", code, "bytes", len(body))
    posts = json.loads(body.decode("utf-8", "ignore"))

    wallpapers = []
    for p in posts:
        link = p.get("link", "")
        if "live-wallpaper" in link:
            wallpapers.append((str(p.get("id")), link))

    print("Wallpaper posts discovered:", len(wallpapers))

    success = 0
    for post_id, link in wallpapers[:4]:
        print("\n===", link)
        try:
            _, _, html_b = get(link)
            html = html_b.decode("utf-8", "ignore")

            tok_m = re.search(r'data-url\s*=\s*"([^"]+)"', html, re.I)
            nonce_m = re.search(r"nonce\s*:\s*'([a-zA-Z0-9_-]+)'", html, re.I)
            token = tok_m.group(1) if tok_m else None
            nonce = nonce_m.group(1) if nonce_m else None
            print("token?", bool(token), "nonce?", bool(nonce), "post_id", post_id)

            if nonce:
                ajax_data = urllib.parse.urlencode(
                    {
                        "action": "link_click_counter",
                        "nonce": nonce,
                        "post_id": post_id,
                    }
                ).encode("utf-8")
                ac, _, ab = get(
                    "https://moewalls.com/wp-admin/admin-ajax.php",
                    data=ajax_data,
                    extra={
                        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
                        "X-Requested-With": "XMLHttpRequest",
                        "Origin": "https://moewalls.com",
                        "Referer": link,
                    },
                )
                print("ajax status", ac, "len", len(ab))

            if not token:
                print("skip: no token in data-url")
                continue

            go = "https://go.moewalls.com/download.php?video=" + urllib.parse.quote(token, safe="")
            dc, dh, db = get(go, extra={"Origin": "https://moewalls.com", "Referer": link}, timeout=60)
            ctype = dh.get("Content-Type", "")
            sig = db[:12]
            is_mp4 = len(db) >= 8 and db[4:8] == b"ftyp"
            print("download status", dc, "ctype", ctype, "sig", sig)
            if is_mp4 or ctype.startswith("video/"):
                success += 1
                print("DOWNLOAD_OK")
            else:
                print("NOT_VIDEO")
        except Exception as e:
            print("ERROR", type(e).__name__, str(e))

    print("\nTOTAL_DOWNLOAD_OK", success)


if __name__ == "__main__":
    main()
