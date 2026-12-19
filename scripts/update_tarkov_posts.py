#!/usr/bin/env python3
"""Refresh cached @tarkov posts from public RSS and enrich links/media."""
import json
import re
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from html import unescape
from pathlib import Path
from urllib.parse import urljoin

FEED_URLS = [
    "https://nitter.gq/tarkov/rss",
    "https://nitter.cf/tarkov/rss",
    "https://rsshub.app/twitter/user/tarkov",
]
OUTPUT = Path("data/tarkov-posts.json")
HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36"}

def lname(tag):
    return tag.rsplit("}", 1)[-1].split(":")[-1].lower()

def first_text(node, names):
    for child in node.iter():
        if lname(child.tag) in names and child.text:
            return child.text.strip()
    return ""

def clean(value):
    value = re.sub(r"<br\\s*/?>", "\\n", value or "", flags=re.I)
    value = re.sub(r"<[^>]+>", " ", value)
    return re.sub(r"\\s+", " ", unescape(value)).strip()

def canonical_post_url(value, base_url):
    value = urljoin(base_url, value) if value else ""
    match = re.search(r"/(?:status|statuses)/(\\d+)", value)
    if match:
        return "https://x.com/tarkov/status/" + match.group(1)
    return value

def fetch_post_image(post_url):
    match = re.search(r"/status/(\\d+)", post_url)
    if not match:
        return ""
    api = "https://cdn.syndication.twimg.com/tweet-result?id=" + match.group(1) + "&lang=en"
    try:
        request = urllib.request.Request(api, headers={**HEADERS, "Referer": "https://x.com/"})
        with urllib.request.urlopen(request, timeout=12) as response:
            tweet = json.loads(response.read().decode("utf-8"))
        photos = tweet.get("photos") or []
        if photos:
            return photos[0].get("url") or photos[0].get("media_url_https") or ""
        for media in tweet.get("mediaDetails") or []:
            if media.get("media_url_https"):
                return media["media_url_https"]
    except Exception as exc:
        print("Media lookup failed for " + post_url + ": " + str(exc))
    return ""

def parse_feed(raw, base_url):
    root = ET.fromstring(raw)
    entries = [entry for entry in root.iter() if lname(entry.tag) in ("item", "entry")]
    posts = []
    for entry in entries:
        title = first_text(entry, {"title"})
        description = first_text(entry, {"description", "summary", "encoded", "content"})
        raw_body = description or title
        body = clean(raw_body)
        link = ""
        published = ""
        image = ""
        for child in entry.iter():
            tag = lname(child.tag)
            value = (child.text or "").strip()
            if tag == "link":
                candidate = child.attrib.get("href") or value
                if candidate and not link:
                    link = candidate
            elif tag in {"guid", "id"} and value and not link:
                link = value
            elif tag in {"pubdate", "published", "updated"}:
                published = value
            elif tag in {"thumbnail", "content", "enclosure"} and child.attrib.get("url") and not image:
                image = child.attrib["url"]
        if description:
            image_match = re.search(r"""<img[^>]+src=["']([^"']+)["']""", description, re.I)
            if image_match and not image:
                image = image_match.group(1)
            if not link:
                link_match = re.search(r"""<a[^>]+href=["']([^"']+)["']""", description, re.I)
                if link_match:
                    link = link_match.group(1)
        link = canonical_post_url(link, base_url)
        image = urljoin(base_url, image) if image else ""
        # Nitter rewrites t.co links under its own hostname; restore the real short-link domain.
        body = re.sub(r"https?://[^/]+/t\\.co/", "https://t.co/", body)
        if body and link.startswith(("https://x.com/", "https://twitter.com/")):
            if not image:
                image = fetch_post_image(link)
            posts.append({"text": body, "url": link.replace("https://twitter.com/", "https://x.com/"), "published": published, "image": image})
        if len(posts) >= 5:
            break
    return posts

def main():
    errors = []
    for feed_url in FEED_URLS:
        try:
            request = urllib.request.Request(feed_url, headers={**HEADERS, "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml"})
            with urllib.request.urlopen(request, timeout=25) as response:
                raw = response.read()
            posts = parse_feed(raw, feed_url)
            if not posts:
                raise RuntimeError("feed returned no usable posts")
            OUTPUT.parent.mkdir(parents=True, exist_ok=True)
            payload = {
                "account": "tarkov",
                "source": feed_url,
                "updated_at": datetime.now(timezone.utc).isoformat(),
                "posts": posts
            }
            OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\\n", encoding="utf-8")
            image_count = sum(bool(post["image"]) for post in posts)
            print(f"Saved {len(posts)} posts from {feed_url}; {image_count} with images")
            return
        except Exception as exc:
            errors.append(f"{feed_url}: {exc}")
            print(errors[-1])
    raise RuntimeError("All public feed sources failed; previous cache left unchanged. " + " | ".join(errors))

if __name__ == "__main__":
    main()
