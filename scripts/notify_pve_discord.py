#!/usr/bin/env python3
"""Send Discord notifications for newly published PvE changes.

The feed commit is the publication event. Do not block delivery waiting for
Cloudflare edge propagation: a newly deployed Pages detail URL can take time
to become available globally even after the build succeeds.
"""
import json
import os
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

    # Discord receives the notification immediately after the feed commit.
    # The detail link may take a short time to propagate through Cloudflare.
    for start in range(0, len(fresh), 10):
        embeds = []
        for change in fresh[start:start + 10]:
            stamp = int(change.get("time") or 0)
            page = str(change["page"]).lstrip("/")
            embeds.append({
                "title": str(change.get("name") or "PvE game data change")[:256],
                "url": BASE + "/" + page,
                "description": str(change.get("summary") or "A PvE change was detected.")[:4000],
                "color": 0x8E63B6,
                "fields": [
                    {"name": "Category", "value": str(change.get("source") or "Game data")[:100], "inline": True},
                    {"name": "Change", "value": str(change.get("kind") or "UPDATED")[:100], "inline": True},
                    {"name": "Detected", "value": f"<t:{stamp}:F>" if stamp else "Time unavailable", "inline": False}
                ],
                "footer": {"text": "TarkovInfo • PvE change monitor"}
            })
        payload = {
            "username": "TarkovInfo PvE Monitor",
            "embeds": embeds,
            "allowed_mentions": {"parse": []}
        }
        request = urllib.request.Request(
            WEBHOOK,
            data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            headers={"Content-Type": "application/json", "User-Agent": "TarkovInfo-PvE-Discord-Notifier/1.1"},
            method="POST"
        )
        with urllib.request.urlopen(request, timeout=20) as response:
            if response.status not in (200, 204):
                raise SystemExit(f"Discord webhook returned unexpected HTTP status {response.status}.")
        print(f"Sent {len(embeds)} PvE change notification(s) to Discord.")


if __name__ == "__main__":
    main()
