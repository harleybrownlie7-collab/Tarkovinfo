#!/usr/bin/env python3
"""Refresh cached public X timelines, excluding replies."""
import json
import re
import xml.etree.ElementTree as ET
import urllib.error
import urllib.request
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

ACCOUNTS = {
    "tarkov": Path("data/tarkov-posts.json"),
    "nikgeneburn": Path("data/nikita-posts.json"),
    "clownprincetark": Path("data/clownprince-posts.json"),
}
API_TEMPLATE = "https://api.fxtwitter.com/2/profile/{}/statuses?count=20&with_replies=1"
MEDIA_TEMPLATE = "https://api.fxtwitter.com/2/profile/{}/media?count=20"
RSS_TEMPLATE = "https://fxtwitter.com/{}/feed.xml"
NITTER_RSS_TEMPLATE = "https://nitter.gq/{}/rss"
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


def first_video(status):
    """Return a directly playable MP4 rendition for native X video posts."""
    media = status.get("media") or {}
    for video in media.get("videos") or []:
        formats = video.get("formats") or []
        mp4s = [item for item in formats if item.get("container") == "mp4" and item.get("url")]
        if mp4s:
            mp4s.sort(key=lambda item: (item.get("bitrate") or 0, item.get("height") or 0), reverse=True)
            return mp4s[0]["url"]
        direct = video.get("url") or video.get("transcode_url") or ""
        if direct and (".mp4" in direct.lower() or "video.twimg.com" in direct.lower()):
            return direct
    external = media.get("external") or {}
    if external.get("type") == "video":
        return external.get("url") or ""
    return ""


def fetch_rss_posts(account):
    """Fallback to FxTwitter RSS, then a public Nitter mirror."""
    for template in (RSS_TEMPLATE, NITTER_RSS_TEMPLATE):
        url = template.format(account)
        request = urllib.request.Request(url, headers={
            "User-Agent": HEADERS["User-Agent"],
            "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml",
        })
        try:
            with urllib.request.urlopen(request, timeout=35) as response:
                root = ET.fromstring(response.read())
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, ET.ParseError) as exc:
            print(f"WARNING: RSS source failed for @{account} at {url}: {exc}")
            continue

        posts = []
        for item in root.findall(".//item"):
            link = (item.findtext("link") or "").strip()
            title = (item.findtext("title") or "").strip()
            description = (item.findtext("description") or "").strip()
            text = re.sub(r"<[^>]+>", " ", description or title)
            text = re.sub(r"\s+", " ", text).strip()
            text = re.sub(r"https?://nitter\.gq/t\.co/", "https://t.co/", text, flags=re.I)
            match = re.search(r"/status/(\d+)", link)
            if not match or not text:
                continue
            image = ""
            image_match = re.search(r"""<img\b[^>]*src=["']([^"']+)""", description, re.I)
            if image_match:
                image = image_match.group(1)
            for node in item.iter():
                if node.tag.rsplit("}", 1)[-1] in ("thumbnail", "content", "enclosure"):
                    candidate = node.attrib.get("url") or node.attrib.get("href") or ""
                    if candidate and re.match(r"^https?://", candidate):
                        image = candidate
                        break
            posts.append({
                "text": text,
                "url": f"https://x.com/{account}/status/{match.group(1)}",
                "published": (item.findtext("pubDate") or "").strip(),
                "image": image,
                "video": "",
            })
        if posts:
            def published_epoch(post):
                value = post.get("published") or ""
                try:
                    return parsedate_to_datetime(value).timestamp()
                except (TypeError, ValueError, OverflowError):
                    try:
                        return datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp()
                    except (TypeError, ValueError, OverflowError):
                        return 0
            posts.sort(key=published_epoch, reverse=True)
            print(f"Loaded @{account} posts from {url}")
            return posts[:5], url
    return [], ""

def fetch_timeline(account, template):
    api_url = template.format(account)
    request = urllib.request.Request(api_url, headers=HEADERS)
    try:
        with urllib.request.urlopen(request, timeout=35) as response:
            payload = json.loads(response.read().decode("utf-8", errors="replace"))
        if payload.get("code") == 200 and isinstance(payload.get("results"), list):
            posts = []
            for status in payload["results"]:
                if not isinstance(status, dict) or status.get("type", "status") != "status":
                    continue
                if any(status.get(key) for key in (
                    "in_reply_to_status_id", "in_reply_to_user_id",
                    "in_reply_to_screen_name", "reply_to"
                )) or status.get("is_reply") is True:
                    continue
                post_id = str(status.get("id") or "").strip()
                text = (status.get("text") or "").strip()
                if not post_id.isdigit() or not text:
                    continue
                if re.match(r"^@[A-Za-z0-9_]+(?:\s+@[A-Za-z0-9_]+)*\s", text):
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
                    "video": first_video(status),
                })
            if posts:
                def published_epoch(post):
                    value = post.get("published") or ""
                    try:
                        return parsedate_to_datetime(value).timestamp()
                    except (TypeError, ValueError, OverflowError):
                        try:
                            return datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp()
                        except (TypeError, ValueError, OverflowError):
                            return 0
                posts.sort(key=published_epoch, reverse=True)
                return posts[:5], api_url
        print(f"WARNING: FxTwitter returned no usable posts for @{account} from {api_url}.")
    except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        print(f"WARNING: FxTwitter request failed for @{account} from {api_url}: {exc}")
    return [], ""


def fetch_posts(account):
    """Prefer full timelines, then RSS mirrors, then media-only API results."""
    posts, source = fetch_timeline(account, API_TEMPLATE)
    if posts:
        return posts, source

    # RSS mirrors preserve text-only posts, so try them before the media-only endpoint.
    posts, source = fetch_rss_posts(account)
    if posts:
        return posts, source

    return fetch_timeline(account, MEDIA_TEMPLATE)

def main():
    for account, output in ACCOUNTS.items():
        posts, source = fetch_posts(account)
        if not posts:
            print(f"No usable posts for @{account}; existing cache left untouched.")
            continue
        output.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "account": account,
            "source": source,
            "updated_at": datetime.now(timezone.utc).isoformat(),
            "posts": posts,
        }
        output.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"Saved {len(posts)} @{account} posts; {sum(bool(p['image']) for p in posts)} with images.")


if __name__ == "__main__":
    main()
