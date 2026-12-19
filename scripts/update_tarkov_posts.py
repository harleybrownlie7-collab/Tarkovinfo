#!/usr/bin/env python3
"""Refresh the cached @tarkov feed from the public Sotwe profile.

The cache is only replaced after a page has been fetched and at least one
usable post with a real status ID has been extracted. A failed scrape leaves
the last known-good cache untouched.
"""
import json
import re
import urllib.request
import urllib.error
from datetime import datetime, timezone
from html import unescape
from pathlib import Path
from urllib.parse import urljoin

from bs4 import BeautifulSoup

PROFILE_URL = "https://www.sotwe.com/tarkov"
OUTPUT = Path("data/tarkov-posts.json")
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
}


def clean_text(value):
    value = unescape(value or "")
    value = re.sub(r"\s+", " ", value)
    return value.strip()


def status_id(href):
    match = re.search(r"/(?:tarkov/)?status/(\d+)", href or "")
    return match.group(1) if match else ""


def image_url(node):
    for img in node.find_all("img"):
        for attr in ("src", "data-src", "data-original"):
            value = (img.get(attr) or "").strip()
            if "pbs.twimg.com/media/" in value:
                return value.replace("&amp;", "&")
        srcset = img.get("srcset") or ""
        for candidate in srcset.split(","):
            value = candidate.strip().split(" ")[0]
            if "pbs.twimg.com/media/" in value:
                return value
    return ""


def extract_posts(raw_html):
    soup = BeautifulSoup(raw_html, "html.parser")
    found = {}
    for anchor in soup.find_all("a", href=True):
        sid = status_id(anchor["href"])
        if not sid or sid in found:
            continue

        # Sotwe's post body and media are nested around the status permalink.
        # Walk upward and use the smallest useful ancestor to avoid collecting
        # the entire profile page as one post.
        node = anchor
        chosen = None
        for _ in range(9):
            if node is None:
                break
            text = clean_text(node.get_text(" ", strip=True))
            media = image_url(node)
            if len(text) >= 35 and (media or len(text) >= 90):
                chosen = (node, text, media)
                if media or len(text) >= 180:
                    break
            node = node.parent

        if not chosen:
            continue

        node, text, media = chosen
        # Remove obvious profile/action labels and keep the actual post copy.
        text = re.sub(r"\bSee More\b", " ", text, flags=re.I)
        text = re.sub(r"\s+", " ", text).strip()
        if len(text) < 25:
            continue

        # Avoid accidentally treating engagement counters as part of the post.
        text = re.split(r"\s+\d{1,3}(?:\.\d+)?[KMB]?\s+\d{1,3}(?:\.\d+)?[KMB]?\s+\d{1,3}(?:\.\d+)?[KMB]?\s*$", text)[0].strip()
        found[sid] = {
            "text": text,
            "url": f"https://x.com/tarkov/status/{sid}",
            "published": "",
            "image": media,
        }

    return list(found.values())


def main():
    request = urllib.request.Request(PROFILE_URL, headers=HEADERS)
    try:
        with urllib.request.urlopen(request, timeout=35) as response:
            raw_html = response.read().decode("utf-8", errors="replace")
    except urllib.error.HTTPError as exc:
        if exc.code == 403:
            print(
                f"WARNING: {PROFILE_URL} returned HTTP 403 (source blocked automated access). "
                "Keeping the last known-good feed; this scheduled refresh is treated as a "
                "successful no-op so it does not create repeated failed workflow runs."
            )
            return
        raise
    except (urllib.error.URLError, TimeoutError) as exc:
        print(
            f"WARNING: Could not reach {PROFILE_URL}: {exc}. "
            "Keeping the last known-good feed; no update was made."
        )
        return

    posts = extract_posts(raw_html)
    if not posts:
        raise RuntimeError(
            "Sotwe loaded, but no usable post permalinks were found. "
            "Keeping the previous cache unchanged."
        )

    posts = posts[:5]
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "account": "tarkov",
        "source": PROFILE_URL,
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "posts": posts,
    }
    OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Saved {len(posts)} posts from {PROFILE_URL}; {sum(bool(p['image']) for p in posts)} with images")


if __name__ == "__main__":
    main()
