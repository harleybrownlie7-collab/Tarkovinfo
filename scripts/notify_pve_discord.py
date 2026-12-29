#!/usr/bin/env python3
"""Send separate mode-specific EFT change summaries, deduplicated across workflow runs."""
import hashlib
import json
import os
import urllib.request
from collections import Counter
from pathlib import Path

WEBHOOK = os.environ.get("TARKOV_PVE_DISCORD_WEBHOOK", "").strip()
AFTER = Path(os.environ.get("AFTER_FEED", "data/tarkov-game-changes.json"))
SENT = Path(os.environ.get("SENT_CHANGES_FILE", "data/pve-discord-sent.json"))
BASE = os.environ.get("SITE_BASE_URL", "https://tarkovinfo.pages.dev").rstrip("/")
CATEGORY_NAMES = {
    "maps": "Maps",
    "tasks": "Quests",
    "items": "Items",
    "traders": "Traders",
    "barters": "Barters",
    "crafts": "Hideout crafts",
    "hideout": "Hideout stations",
    "season": "Season data",
    "local-files": "Local files",
}


def load_json(path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def fingerprint(change):
    # Ignore generated timestamps and detail-page filenames so the same
    # underlying data change cannot be announced again on a later scan.
    stable = {
        key: change.get(key)
        for key in ("mode", "source", "kind", "name", "field", "before", "after", "summary")
    }
    raw = json.dumps(stable, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def main():
    if not WEBHOOK:
        raise SystemExit("TARKOV_PVE_DISCORD_WEBHOOK is missing; cannot deliver PvE notifications.")

    feed = load_json(AFTER, {"changes": []})
    sent_data = load_json(SENT, {"sent": []})
    sent = set(sent_data.get("sent", []))
    before_path = Path(os.environ.get("BEFORE_FEED", "/tmp/tarkov-game-changes-before.json"))
    before_feed = load_json(before_path, {"changes": []})
    already_in_previous_feed = {fingerprint(x) for x in before_feed.get("changes", []) if x.get("mode") == "pve" and x.get("page") and not x.get("test") and not str(x.get("name", "")).startswith("TEST ONLY")}
    fresh = []
    fresh_ids = []
    for change in feed.get("changes", []):
        # Synthetic test records must never generate public Discord alerts.
        if change.get("test") or str(change.get("name", "")).startswith("TEST ONLY"):
            continue
        if change.get("mode") != "pve" or not change.get("page"):
            continue
        source = str(change.get("source", "")).lower()
        field = str(change.get("field", "")).replace("_", "").replace("-", "").replace(" ", "").lower()
        if field in {"taskimagelink", "imagelink", "image512pxlink", "iconlink", "gridimagelink", "wikilink", "taskunlock", "questunlock"}:
            continue
        if source == "maps" and "loot" in field:
            continue
        event_id = fingerprint(change)
        if event_id not in sent and event_id not in already_in_previous_feed and event_id not in fresh_ids:
            fresh.append(change)
            fresh_ids.append(event_id)

    if not fresh:
        print("No unannounced PvE changes.")
        return

    mode_changes = fresh
    counts = Counter(CATEGORY_NAMES.get(str(x.get("source")), "Other") for x in mode_changes)
    breakdown = " · ".join(f"{name}: {count}" for name, count in sorted(counts.items()))
    scan_time = max(int(x.get("time", 0)) for x in mode_changes)
    archived_page = next((str(x.get("page", "")).strip() for x in mode_changes if str(x.get("page", "")).strip()), "")
    report_url = f"{BASE}/{archived_page.lstrip('/')}" if archived_page else f"{BASE}/game-change-batch.html?time={scan_time}&mode=pve"
    embed = {
        "title": "EFT Updates — PvE",
        "description": f"**{len(mode_changes)}** new PvE changes detected. [View PvE changes]({report_url})",
        "color": 0xA855D8,
    }
    if breakdown:
        embed["footer"] = {"text": breakdown[:2048]}
    embeds = [embed]

    payload = {
        "username": "TarkovInfo",
        "embeds": embeds,
        "allowed_mentions": {"parse": []}
    }
    request = urllib.request.Request(
        WEBHOOK,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": "TarkovInfo-PvE-Discord-Notifier/3.0"},
        method="POST"
    )
    with urllib.request.urlopen(request, timeout=20) as response:
        if response.status not in (200, 204):
            raise SystemExit(f"Discord webhook returned unexpected HTTP status {response.status}.")

    sent.update(already_in_previous_feed)
    sent.update(fresh_ids)
    SENT.parent.mkdir(parents=True, exist_ok=True)
    SENT.write_text(json.dumps({"sent": sorted(sent)}, separators=(",", ":")), encoding="utf-8")
    print(f"Sent PvE embed: {len(fresh)} changes.")

if __name__ == "__main__":
    main()
