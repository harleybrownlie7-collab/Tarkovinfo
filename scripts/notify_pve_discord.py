#!/usr/bin/env python3
"""Send one compact summary notification for newly published PvE changes."""
import json
import os
import urllib.request
from collections import Counter
from pathlib import Path

WEBHOOK = os.environ.get("TARKOV_PVE_DISCORD_WEBHOOK", "").strip()
BEFORE = Path(os.environ.get("BEFORE_FEED", "/tmp/tarkov-game-changes-before.json"))
AFTER = Path(os.environ.get("AFTER_FEED", "data/tarkov-game-changes.json"))
BASE = os.environ.get("SITE_BASE_URL", "https://tarkovinfo.pages.dev").rstrip("/")
CATEGORY_NAMES = {
    "maps": "Maps & bosses",
    "tasks": "Quests",
    "items": "Items & equipment",
    "traders": "Traders",
    "local-files": "Local game files",
}


def load(path):
    try:
        return json.loads(path.read_text(encoding="utf-8")).get("changes", [])
    except (OSError, ValueError, AttributeError):
        return []


def main():
    if not WEBHOOK:
        raise SystemExit("TARKOV_PVE_DISCORD_WEBHOOK is missing; cannot deliver PvE notifications.")

    old_pages = {str(x.get("page")) for x in load(BEFORE) if x.get("page")}
    fresh = [
        x for x in load(AFTER)
        if x.get("mode") == "pve" and x.get("page")
        and str(x.get("page")) not in old_pages
    ]
    if not fresh:
        print("No newly published PvE changes to notify.")
        return

    counts = Counter(CATEGORY_NAMES.get(str(x.get("source")), str(x.get("source") or "Other").title()) for x in fresh)
    category_lines = [f"`{name}`: **{count}**" for name, count in sorted(counts.items())]
    description = (
        f"**{len(fresh)}** new PvE changes were found.\n\n"
        f"[View changes]({BASE}/changes.html)"
    )
    embed = {
        "title": "EFT Updates — PvE Information",
        "description": description,
        "color": 0xA855D8,
        "fields": [
            {"name": "Changes by File", "value": "\n".join(category_lines)[:1024], "inline": False}
        ],
        "footer": {"text": "TarkovInfo • PvE change monitor"}
    }
    payload = {
        "username": "TarkovInfo PvE Monitor",
        "embeds": [embed],
        "allowed_mentions": {"parse": []}
    }
    request = urllib.request.Request(
        WEBHOOK,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": "TarkovInfo-PvE-Discord-Notifier/1.2"},
        method="POST"
    )
    with urllib.request.urlopen(request, timeout=20) as response:
        if response.status not in (200, 204):
            raise SystemExit(f"Discord webhook returned unexpected HTTP status {response.status}.")
    print(f"Sent one PvE summary for {len(fresh)} change(s): " + ", ".join(f"{k}={v}" for k, v in sorted(counts.items())))


if __name__ == "__main__":
    main()
