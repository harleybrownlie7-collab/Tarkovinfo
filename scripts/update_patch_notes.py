#!/usr/bin/env python3
"""Refresh the five latest numbered Escape from Tarkov patches from Steam news."""
import html
import json
import re
import urllib.request
from html.parser import HTMLParser
from pathlib import Path
from datetime import datetime, timezone

API = "https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=3932890&count=100&maxlength=0"
PAGE = Path("patch-notes.html")
START = "<!-- AUTO-PATCHES-START -->"
END = "<!-- AUTO-PATCHES-END -->"

class NotesParser(HTMLParser):
    """Preserve announcement headings, paragraphs, emphasis and bullet lists."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out, self.current, self.skip_depth = [], [], 0

    def flush(self):
        value = html.escape("".join(self.current))
        self.current = []
        if value:
            self.out.append(value)

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.skip_depth += 1
            return
        if self.skip_depth:
            return
        if tag in ("p", "h3", "ul", "ol", "li", "strong", "b", "em", "i"):
            self.flush()
            mapped = {"b": "strong", "i": "em"}.get(tag, tag)
            self.out.append(f"<{mapped}>")
        elif tag == "br":
            self.flush()
            self.out.append("<br>")

    def handle_endtag(self, tag):
        if tag in ("script", "style") and self.skip_depth:
            self.skip_depth -= 1
            return
        if self.skip_depth:
            return
        if tag in ("p", "h3", "ul", "ol", "li", "strong", "b", "em", "i"):
            self.flush()
            mapped = {"b": "strong", "i": "em"}.get(tag, tag)
            self.out.append(f"</{mapped}>")

    def handle_data(self, data):
        if not self.skip_depth:
            self.current.append(data)

    def result(self):
        self.flush()
        return "".join(self.out)

def esc(value):
    return html.escape(str(value or ""), quote=True)

def version_key(version):
    return tuple(int(part) for part in version.split("."))

page = PAGE.read_text(encoding="utf-8")
if START not in page or END not in page:
    raise SystemExit("Automatic update markers missing; refusing to overwrite page.")
left, rest = page.split(START, 1)
current_block, right = rest.split(END, 1)

# Existing cards are retained as a fallback when Steam temporarily omits a release.
merged = {}
for card in re.findall(r'<article class="patch">.*?</article>', current_block, flags=re.S):
    heading = re.search(r"<h2>.*?(?:Patch|Update)\s+(\d+(?:\.\d+)+).*?</h2>", card, flags=re.I | re.S)
    if heading:
        version = heading.group(1)
        merged[version] = card

request = urllib.request.Request(API, headers={"User-Agent": "TarkovInfoPatchBot/3.0"})
with urllib.request.urlopen(request, timeout=45) as response:
    payload = json.loads(response.read().decode("utf-8"))

found = {}
for item in payload.get("appnews", {}).get("newsitems", []):
    title = (item.get("title") or "").strip()
    match = re.search(r"\b(?:Patch|Update)\s+(\d+(?:\.\d+)+)\b", title, re.I)
    if not match:
        continue
    version = match.group(1)
    contents = item.get("contents") or ""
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
    if not body:
        continue
    published = int(item.get("date") or 0)
    date_label = datetime.fromtimestamp(published, timezone.utc).strftime("%d %B %Y") if published > 0 else "Date unavailable"
    card = (
        '<article class="patch"><div class="patch-head"><h2>' + esc(title) +
        '</h2><span class="date">' + esc(date_label) +
        '</span></div><div class="patch-scroll" tabindex="0" aria-label="Scrollable full patch notes">' +
        '<div class="patch-body">' + body +
        '</div></div><div class="patch-foot"><a class="source" href="' + esc(item.get("url") or "") +
        '" target="_blank" rel="noopener noreferrer">Read official announcement ↗</a></div></article>'
    )
    found[version] = card

# Steam content takes precedence when present; otherwise the existing curated card survives.
merged.update(found)
latest_versions = sorted(merged, key=version_key, reverse=True)[:5]
if len(latest_versions) < 5:
    raise SystemExit(f"Only have {len(latest_versions)} numbered patch cards; leaving page unchanged.")

cards = [merged[version] for version in latest_versions]
updated = left + START + "\n" + "\n".join(cards) + "\n" + END + right
if updated != page:
    PAGE.write_text(updated, encoding="utf-8")
    print("Updated latest five numbered patches; retained releases missing from Steam until five newer versions push them out.")
else:
    print("Patch notes already current.")
