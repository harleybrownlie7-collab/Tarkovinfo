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
    """Preserve announcement headings, paragraphs, emphasis and bullet lists."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out = []
        self.current = []
        self.skip_depth = 0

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

# Keep the current cards as a fallback. Steam's feed can temporarily omit an
# announcement (as happened with Patch 1.4.0.0); an existing numbered patch
# must remain until five newer numbered releases have pushed it out.
page = PAGE.read_text(encoding="utf-8")
start, end = "<!-- AUTO-PATCHES-START -->", "<!-- AUTO-PATCHES-END -->"
if start not in page or end not in page:
    raise SystemExit("Automatic update markers missing; refusing to overwrite page.")
left, rest = page.split(start, 1)
current_block, right = rest.split(end, 1)

def version_key(version):
    return tuple(int(part) for part in version.split("."))

merged = {}
for card in re.findall(r'<article class="patch">.*?</article>', current_block, flags=re.S):
    heading = re.search(r"<h2>.*?Patch\\s+(\\d+(?:\\.\\d+)+).*?</h2>", card, flags=re.I | re.S)
    if heading:
        version = heading.group(1)
        merged[version] = {"version": version, "card": card}

for version, patch in found.items():
    card = (
        '<article class="patch"><div class="patch-head"><h2>' + esc(patch["title"]) +
        '</h2><span class="date">' + esc(patch["date"]) +
        '</span></div><div class="patch-scroll" tabindex="0" aria-label="Scrollable full patch notes">' +
        '<div class="patch-body">' + patch["body"] +
        '</div></div><div class="patch-foot"><a class="source" href="' + esc(patch["url"]) +
        '" target="_blank" rel="noopener noreferrer">Read official announcement ↗</a></div></article>'
    )
    merged[version] = {"version": version, "card": card}

latest = sorted(merged.values(), key=lambda p: version_key(p["version"]), reverse=True)[:5]
if len(latest) < 5:
    raise SystemExit(f"Only have {len(latest)} numbered patch cards after merging Steam and existing page; leaving page unchanged.")

cards = [p["card"] for p in latest]
updated = left + start + "\\n" + "\\n".join(cards) + "\\n" + end + right
if updated != page:
    PAGE.write_text(updated, encoding="utf-8")
    print("Updated latest five numbered patches; retained existing releases missing from Steam until displaced by newer versions.")
else:
    print("Patch notes already current.")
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
