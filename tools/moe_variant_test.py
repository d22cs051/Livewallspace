import re
import ssl
import urllib.parse
import urllib.request

ssl._create_default_https_context = ssl._create_unverified_context
ua = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36"
link = "https://moewalls.com/anime/arknights-endfield-perlica-in-talos-ii-live-wallpaper/"
html = urllib.request.urlopen(
    urllib.request.Request(link, headers={"User-Agent": ua}), timeout=30
).read().decode("utf-8", "ignore")

anchor_match = re.search(r'(?is)<a[^>]*class="[^"]*lcc-wall[^"]*"[^>]*>', html)
if not anchor_match:
    raise SystemExit("no lcc-wall anchor found")

anchor = anchor_match.group(0)
tok_match = re.search(r'data-url\s*=\s*"([^"]+)"', anchor, re.I)
if not tok_match:
    raise SystemExit("no data-url token on lcc-wall anchor")

token = tok_match.group(1)
print("token", token)

variants = {
    "raw": token,
    "decoded": urllib.parse.unquote(token),
    "quoted": urllib.parse.quote(token, safe=""),
}

for name, val in variants.items():
    url = "https://go.moewalls.com/download.php?video=" + val
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": ua,
            "Referer": link,
            "Origin": "https://moewalls.com",
            "Accept": "*/*",
        },
    )
    with urllib.request.urlopen(req, timeout=40) as r:
        body = r.read(200)
        ctype = r.headers.get("Content-Type", "")
        print(name, "status", r.status, "ctype", ctype, "sig", body[:32])
