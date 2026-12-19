#!/usr/bin/env python3
"""Refresh the cached official @tarkov feed through the FxTwitter timeline API.

The previous Sotwe HTML scraper was blocked with HTTP 403. This version uses
FxTwitter's documented JSON timeline endpoint. The cache is only replaced
after a valid response containing usable posts has been received.
"""
import json
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

API_URL = "https://api.fxtwitter.com/2/profile/tarkov/statuses?count=20"
OUTPUT = Path("data/tarkov-posts.json")
HEADERS = {
    "User-Agent": "TarkovInfo/1.0 (+https://tarkovinfo.pages.dev)",
    "Accept": "application/json",
}


def first_image(status):
    media = status.get("media") or {}
    photos = media.get("photos") or []
    for photo in photos:
        url = photo.get("url")
        if url:
            return url
    videos = media.get("videos") or []
    for video in videos:
        url = video.get("thumbnail_url")
        if url:
            return url
    external = media.get("external") or {}
    return external.get("thumbnail_url") or ""


def fetch_posts():
    request = urllib.request.Request(API_URL, headers=HEADERS)
    try:
        with urllib.request.urlopen(request, timeout=35) as response:
            payload = json.loads(response.read().decode("utf-8", errors="replace"))
    except urllib.error.HTTPError as exc:
        print(
            f"WARNING: FxTwitter returned HTTP {exc.code}. "
            "Keeping the last known-good feed; no update was made."
        )
        return []
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        print(
            f"WARNING: Could not retrieve a valid FxTwitter response: {exc}. "
            "Keeping the last known-good feed; no update was made."
        )
        return []

    if payload.get("code") != 200 or not isinstance(payload.get("results"), list):
        print(
            f"WARNING: FxTwitter returned an unexpected response "
            f"(code={payload.get('code')!r}). Keeping the previous feed."
        )
        return []

    posts = []
    for status in payload["results"]:
        if not isinstance(status, dict) or status.get("type", "status") != "status":
            continue
        post_id = str(status.get("id") or "").strip()
        text = (status.get("text") or "").strip()
        if not post_id.isdigit() or not text:
            continue

        author = status.get("author") or {}
        handle = (author.get("screen_name") or "").lower()
        if handle and handle != "tarkov":
            continue

        posts.append({
            "text": text,
            "url": f"https://x.com/tarkov/status/{post_id}",
            "published": status.get("created_at") or "",
            "image": first_image(status),
        })
        if len(posts) == 5:
            break

    return posts


def main():
    posts = fetch_posts()
    if not posts:
        print("No usable official posts received. Existing cache left untouched.")
        return

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "account": "tarkov",
        "source": API_URL,
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "posts": posts,
    }
    OUTPUT.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(
        f"Saved {len(posts)} official @tarkov posts; "
        f"{sum(bool(post['image']) for post in posts)} with images."
    )


if __name__ == "__main__":
    main()
