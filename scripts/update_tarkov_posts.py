#!/usr/bin/env python3
"""Refresh cached @tarkov posts using public RSS mirrors; preserve cache on failure."""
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

def lname(tag):
    return tag.rsplit("}", 1)[-1].split(":")[-1].lower()

def first_text(node, names):
    for child in node.iter():
        if lname(child.tag) in names and child.text:
            return child.text.strip()
    return ""

def clean(value):
    value = re.sub(r"<br\s*/?>", "\n", value or "", flags=re.I)
    value = re.sub(r"<[^>]+>", " ", value)
    return re.sub(r"\s+", " ", unescape(value)).strip()

def parse_feed(raw, base_url):
    root = ET.fromstring(raw)
    entries = [e for e in root.iter() if lname(e.tag) in ("item", "entry")]
    posts = []
    for entry in entries:
        title = first_text(entry, {"title"})
        description = first_text(entry, {"description", "summary", "encoded", "content"})
        body = clean(description or title)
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
            img_match = re.search(r'<img[^>]+src=["\\']([^"\\']+)["\\']', description, re.I)
            if img_match and not image:
                image = img_match.group(1)
            if not link:
                link_match = re.search(r'<a[^>]+href=["\\']([^"\\']+)["\\']', description, re.I)
                if link_match:
                    link = link_match.group(1)
        link = urljoin(base_url, link) if link else ""
        image = urljoin(base_url, image) if image else ""
        if body and link.startswith(("https://", "http://")):
            posts.append({"text": body, "url": link, "published": published, "image": image})
        if len(posts) >= 5:
            break
    return posts

def main():
    errors = []
    for feed_url in FEED_URLS:
        try:
            req = urllib.request.Request(feed_url, headers={
                "User-Agent": "Mozilla/5.0 (compatible; TarkovInfoFeedBot/1.0)",
                "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml"
            })
            with urllib.request.urlopen(req, timeout=25) as response:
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
            OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            print(f"Saved {len(posts)} posts from {feed_url}")
            return
        except Exception as exc:
            errors.append(f"{feed_url}: {exc}")
            print(errors[-1])
    raise RuntimeError("All public feed sources failed; previous cache left unchanged. " + " | ".join(errors))

if __name__ == "__main__":
    main()
