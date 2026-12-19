#!/usr/bin/env python3
"""Refresh the five latest numbered Escape from Tarkov patches from Steam's news API."""
import html
import json
import re
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

API = "https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=3932890&count=100&maxlength=0"
PAGE = Path("patch-notes.html")
request = urllib.request.Request(API, headers={"User-Agent": "TarkovInfoPatchBot/2.0"})
with urllib.request.urlopen(request, timeout=45) as response:
    payload = json.loads(response.read().decode("utf-8"))

class NotesParser(HTMLParser):
    """Keep the announcement's headings, paragraphs and lists readable."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out = []
        self.current = []
        self.list_depth = 0
        self.skip_depth = 0

    def flush(self, tag):
        value = html.escape("".join(self.current).strip())
        self.current = []
        if value:
            self.out.append(f"<{tag}>{value}</{tag}>")

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.skip_depth += 1
            return
        if self.skip_depth:
            return
        if tag in ("h1", "h2", "h3", "h4"):
            self.flush("p")
            self.current = []
            self.block_tag = tag
        elif tag == "p":
            self.flush("p")
            self.current = []
            self.block_tag = "p"
        elif tag in ("ul", "ol"):
            self.flush("p")
            self.out.append("<ul>")
            self.list_depth += 1
        elif tag == "li":
            self.flush("p")
            self.current = []
            self.block_tag = "li"
        elif tag == "br":
            self.current.append(" ")

    def handle_endtag(self, tag):
        if tag in ("script", "style") and self.skip_depth:
            self.skip_depth -= 1
            return
        if self.skip_depth:
            return
        if tag in ("h1", "h2", "h3", "h4", "p", "li"):
            self.flush("li" if tag == "li" else ("h3" if tag in ("h1", "h2", "h3", "h4") else "p"))
        elif tag in ("ul", "ol") and self.list_depth:
            self.flush("p")
            self.out.append("</ul>")
            self.list_depth -= 1

    def handle_data(self, data):
        if not self.skip_depth:
            self.current.append(data)

    def result(self):
        self.flush("p")
        while self.list_depth:
            self.out.append("</ul>")
            self.list_depth -= 1
        return "\n".join(self.out)

def esc(value):
    return html.escape(str(value or ""), quote=True)

found = {}
for item in payload.get("appnews", {}).get("newsitems", []):
    title = (item.get("title") or "").strip()
    match = re.search(r"\bPatch\s+(\d+(?:\.\d+)+)\b", title, re.I)
    if not match:
        continue
    version = match.group(1)
    if version in found:
        continue
    contents = item.get("contents") or ""
    # Steam announcements use BBCode rather than HTML; normalize common tags.
    conversions = [
        (r"\[h[1-6]\]", "<h3>"), (r"\[/h[1-6]\]", "</h3>"),
        (r"\[list(?:=[^\]]+)?\]", "<ul>"), (r"\[/list\]", "</ul>"),
        (r"\[\*\]", "<li>"), (r"\[/\*\]", "</li>"),
        (r"\[p\]", "<p>"), (r"\[/p\]", "</p>"),
        (r"\[b\]", "<strong>"), (r"\[/b\]", "</strong>"),
        (r"\[i\]", "<em>"), (r"\[/i\]", "</em>"),
    ]
    for pattern, replacement in conversions:
        contents = re.sub(pattern, replacement, contents, flags=re.I)
    contents = re.sub(r"\[/?(?:img|url|video|preview)[^\]]*\]", "", contents, flags=re.I)
    parser = NotesParser()
    parser.feed(contents)
    body = parser.result()
    if body:
        found[version] = {
            "title": title,
            "date": item.get("date", ""),
            "body": body,
            "url": item.get("url") or ""
        }

patches = sorted(found.values(), key=lambda p: p["date"], reverse=True)[:5]
if len(patches) < 5:
    raise SystemExit(f"Only found {len(patches)} numbered patch notes; leaving page unchanged.")

cards = []
for p in patches:
    cards.append(
        '<article class="patch"><div class="patch-head"><h2>' + esc(p["title"]) +
        '</h2><span class="date">' + esc(p["date"]) +
        '</span></div><div class="patch-scroll" tabindex="0" aria-label="Scrollable full patch notes">' +
        '<div class="patch-body">' + p["body"] +
        '</div></div><div class="patch-foot"><a class="source" href="' + esc(p["url"]) +
        '" target="_blank" rel="noopener noreferrer">Read official announcement ↗</a></div></article>'
    )

page = PAGE.read_text(encoding="utf-8")
start, end = "<!-- AUTO-PATCHES-START -->", "<!-- AUTO-PATCHES-END -->"
if start not in page or end not in page:
    raise SystemExit("Automatic update markers missing; refusing to overwrite page.")
left, rest = page.split(start, 1)
_, right = rest.split(end, 1)
updated = left + start + "\n" + "\n".join(cards) + "\n" + end + right
if updated != page:
    PAGE.write_text(updated, encoding="utf-8")
    print("Updated the five latest numbered official patch releases.")
else:
    print("Patch notes already current.")
