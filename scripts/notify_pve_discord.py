#!/usr/bin/env python3
"""Notify the PvE Discord channel only after new PvE detail pages are live."""
import json
import os
import time
import urllib.error
import urllib.request
from pathlib import Path

WEBHOOK = os.environ.get("TARKOV_PVE_DISCORD_WEBHOOK", "").strip()
BEFORE = Path(os.environ.get("BEFORE_FEED", "/tmp/tarkov-game-changes-before.json"))
AFTER = Path(os.environ.get("AFTER_FEED", "data/tarkov-game-changes.json"))
BASE = os.environ.get("SITE_BASE_URL", "https://tarkovinfo.pages.dev").rstrip("/")


def load(path):
    try:
        return json.loads(path.read_text(encoding="utf-8")).get("changes", [])
    except (OSError, ValueError, AttributeError):
        return []


def request(url, payload=None):
    data = None if payload is None else json.dumps(payload, ensure_ascii=False).encode("utf-8")
    headers = {"User-Agent": "TarkovInfo-PvE-Discord-Notifier/1.0"}
    if data is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method="POST" if data is not None else "GET")
    with urllib.request.urlopen(req, timeout=20) as response:
        return response.read()


def main():
    if not WEBHOOK:
        print("PvE Discord webhook secret is not configured; skipping notifications.")
        return
    old_pages = {str(x.get("page")) for x in load(BEFORE) if x.get("page")}
    fresh = [x for x in load(AFTER) if x.get("mode") == "pve" and x.get("page") and str(x.get("page")) not in old_pages]
    if not fresh:
        print("No newly published PvE changes to notify.")
        return

    # Wait until Cloudflare Pages serves each detail page; do not announce unpublished links.
    ready = []
    for change in fresh:
        url = BASE + "/" + str(change["page"]).lstrip("/")
        for attempt in range(20):
            try:
                request(url)
                ready.append((change, url))
                break
            except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError):
                if attempt == 19:
                    print("Detail page did not become available; skipping: " + url)
                else:
                    time.sleep(15)

    # Discord accepts up to 10 embeds per webhook message.
    for start in range(0, len(ready), 10):
        embeds = []
        for change, url in ready[start:start + 10]:
            title = str(change.get("name") or "PvE game data change")[:256]
            description = str(change.get("summary") or "A PvE change was detected.")[:4000]
            stamp = int(change.get("time") or 0)
            embeds.append({
                "title": title,
                "url": url,
                "description": description,
                "color": 0x8E63B6,
                "fields": [
                    {"name": "Category", "value": str(change.get("source") or "Game data")[:100], "inline": True},
                    {"name": "Change", "value": str(change.get("kind") or "UPDATED")[:100], "inline": True},
                    {"name": "Detected", "value": f"<t:{stamp}:F>" if stamp else "Time unavailable", "inline": False}
                ],
                "footer": {"text": "TarkovInfo • PvE change monitor"}
            })
        request(WEBHOOK, {"username": "TarkovInfo PvE Monitor", "embeds": embeds, "allowed_mentions": {"parse": []}})
        print(f"Sent {len(embeds)} PvE change notification(s) to Discord.")


if __name__ == "__main__":
    main()
