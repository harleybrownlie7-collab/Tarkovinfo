#!/usr/bin/env python3
"""Refresh the cached public @tarkov feed. Failed fetches leave the last good JSON untouched."""
import json
import re
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from html import unescape
from pathlib import Path

FEED_URL = "https://rsshub.app/twitter/user/tarkov"
OUTPUT = Path("data/tarkov-posts.json")

def local_name(tag):
    return tag.rsplit("}", 1)[-1].split(":")[-1].lower()

def text_of(node, names):
    for child in node.iter():
        if local_name(child.tag) in names and child.text:
            return child.text.strip()
    return ""

def clean(value):
    value = re.sub(r"<br\\s*/?>", "\\n", value or "", flags=re.I)
    value = re.sub(r"<[^>]+>", " ", value)
    return re.sub(r"\\s+", " ", unescape(value)).strip()

def main():
    request = urllib.request.Request(FEED_URL, headers={
        "User-Agent": "TarkovInfoFeedBot/1.0 (+https://tarkovinfo.pages.dev)",
        "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml"
    })
    with urllib.request.urlopen(request, timeout=25) as response:
        raw = response.read()
    root = ET.fromstring(raw)
    entries = [node for node in root.iter() if local_name(node.tag) in ("item", "entry")]
    posts = []
    for entry in entries:
        title = text_of(entry, {"title"})
        description = text_of(entry, {"description", "summary", "encoded", "content"})
        body = clean(description or title)
        link = ""
        published = ""
        image = ""
        for child in entry.iter():
            name = local_name(child.tag)
            if name == "link":
                link = child.attrib.get("href") or (child.text or "").strip() or link
            elif name in ("pubdate", "published", "updated"):
                published = (child.text or "").strip()
            elif name in ("thumbnail", "content") and child.attrib.get("url") and not image:
                image = child.attrib["url"]
        if body and link.startswith(("https://", "http://")):
            posts.append({"text": body, "url": link, "published": published, "image": image})
        if len(posts) == 5:
            break
    if not posts:
        raise RuntimeError("Feed returned no usable posts; keeping previous cache.")
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    payload = {"account": "tarkov", "source": FEED_URL,
               "updated_at": datetime.now(timezone.utc).isoformat(),
               "posts": posts}
    OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\\n", encoding="utf-8")
    print(f"Saved {len(posts)} posts.")

if __name__ == "__main__":
    main()
