#!/usr/bin/env python3
"""Refresh cached public @tarkov posts; failures never overwrite the last good cache."""
import json
import re
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from html import unescape
from pathlib import Path

FEED_URL = "https://rsshub.app/twitter/user/tarkov"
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

def main():
    req = urllib.request.Request(FEED_URL, headers={
        "User-Agent": "TarkovInfoFeedBot/1.0",
        "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml"
    })
    with urllib.request.urlopen(req, timeout=25) as response:
        root = ET.fromstring(response.read())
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
            if tag == "link":
                link = child.attrib.get("href") or (child.text or "").strip() or link
            elif tag in {"pubdate", "published", "updated"}:
                published = (child.text or "").strip()
            elif tag in {"thumbnail", "content"} and child.attrib.get("url") and not image:
                image = child.attrib["url"]
        if body and link.startswith(("https://", "http://")):
            posts.append({"text": body, "url": link, "published": published, "image": image})
        if len(posts) >= 5:
            break
    if not posts:
        raise RuntimeError("Feed returned no usable posts; keeping previous cache.")
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "account": "tarkov",
        "source": FEED_URL,
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "posts": posts
    }
    OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Saved {len(posts)} posts.")

if __name__ == "__main__":
    main()
