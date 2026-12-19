#!/usr/bin/env python3
import html
import re
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

FEED = "https://steamcommunity.com/games/3932890/rss/"
PAGE = Path("patch-notes.html")
request = urllib.request.Request(FEED, headers={"User-Agent": "TarkovInfoPatchBot/1.0"})
with urllib.request.urlopen(request, timeout=30) as response:
    root = ET.fromstring(response.read())

def clean(value):
    value = re.sub(r"(?is)<(script|style).*?>.*?</\\1>", " ", value or "")
    value = re.sub(r"(?i)<br\\s*/?>|</p>|</li>", " ", value)
    value = re.sub(r"<[^>]+>", " ", value)
    return re.sub(r"\\s+", " ", html.unescape(value)).strip()

found = {}
for item in root.findall(".//item"):
    title = (item.findtext("title") or "").strip()
    match = re.search(r"\\bPatch\\s+(\\d+(?:\\.\\d+)+)\\b", title, re.I)
    if not match:
        continue
    url = (item.findtext("link") or "").strip()
    summary = clean(item.findtext("description") or "")
    if url and summary:
        found.setdefault(match.group(1), {
            "title": title, "date": item.findtext("pubDate") or "",
            "summary": summary[:1800], "url": url
        })
patches = list(found.values())[:5]
if not patches:
    raise SystemExit("No numbered official patch announcements found; leaving page unchanged.")

def esc(value):
    return html.escape(value, quote=True)

cards = []
for p in patches:
    cards.append('<article class="patch"><div class="patch-head"><h2>' + esc(p["title"]) +
        '</h2><span class="date">' + esc(p["date"]) +
        '</span></div><div class="patch-body"><p>' + esc(p["summary"]) +
        '</p><a class="source" href="' + esc(p["url"]) +
        '" target="_blank" rel="noopener noreferrer">Read official announcement ↗</a></div></article>')

page = PAGE.read_text(encoding="utf-8")
start, end = "<!-- AUTO-PATCHES-START -->", "<!-- AUTO-PATCHES-END -->"
if start not in page or end not in page:
    raise SystemExit("Automatic update markers missing; refusing to overwrite page.")
left, rest = page.split(start, 1)
_, right = rest.split(end, 1)
updated = left + start + "\\n" + "\\n".join(cards) + "\\n" + end + right
if updated != page:
    PAGE.write_text(updated, encoding="utf-8")
    print("Updated latest " + str(len(patches)) + " official patch releases.")
else:
    print("Patch notes already current.")
