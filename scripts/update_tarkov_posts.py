#!/usr/bin/env python3
"""Refresh cached public X timelines for Tarkov and Nikita Buyanov."""
import json
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ACCOUNTS = {
    "tarkov": Path("data/tarkov-posts.json"),
    "nikgeneburn": Path("data/nikita-posts.json"),
}
API_TEMPLATE = "https://api.fxtwitter.com/2/profile/{}/statuses?count=20"
HEADERS = {
    "User-Agent": "TarkovInfo/1.0 (+https://tarkovinfo.pages.dev)",
    "Accept": "application/json",
}


def first_image(status):
    media = status.get("media") or {}
    for photo in media.get("photos") or []:
        if photo.get("url"):
            return photo["url"]
    for video in media.get("videos") or []:
        if video.get("thumbnail_url"):
            return video["thumbnail_url"]
    return (media.get("external") or {}).get("thumbnail_url") or ""


def fetch_posts(account):
    api_url = API_TEMPLATE.format(account)
    request = urllib.request.Request(api_url, headers=HEADERS)
    try:
        with urllib.request.urlopen(request, timeout=35) as response:
            payload = json.loads(response.read().decode("utf-8", errors="replace"))
    except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        print(f"WARNING: Could not retrieve @{account}: {exc}. Keeping last known-good cache.")
        return []

    if payload.get("code") != 200 or not isinstance(payload.get("results"), list):
        print(f"WARNING: Unexpected response for @{account}; keeping previous cache.")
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
        if handle and handle != account.lower():
            continue
        posts.append({
            "text": text,
            "url": f"https://x.com/{account}/status/{post_id}",
            "published": status.get("created_at") or "",
            "image": first_image(status),
        })
        if len(posts) == 5:
            break
    return posts


def main():
    for account, output in ACCOUNTS.items():
        posts = fetch_posts(account)
        if not posts:
            print(f"No usable posts for @{account}; existing cache left untouched.")
            continue
        output.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "account": account,
            "source": API_TEMPLATE.format(account),
            "updated_at": datetime.now(timezone.utc).isoformat(),
            "posts": posts,
        }
        output.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\\n", encoding="utf-8")
        print(f"Saved {len(posts)} @{account} posts; {sum(bool(p['image']) for p in posts)} with images.")


if __name__ == "__main__":
    main()
