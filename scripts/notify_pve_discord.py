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
    already_in_previous_feed = {fingerprint(x) for x in before_feed.get("changes", []) if x.get("mode") in ("pve", "regular", "pvp-season") and x.get("page") and not x.get("test") and not str(x.get("name", "")).startswith("TEST ONLY")}
    fresh = []
    fresh_ids = []
    for change in feed.get("changes", []):
        # Synthetic test records must never generate public Discord alerts.
        if change.get("test") or str(change.get("name", "")).startswith("TEST ONLY"):
            continue
        if change.get("mode") not in ("pve", "regular", "pvp-season") or not change.get("page"):
            continue
        event_id = fingerprint(change)
        if event_id not in sent and event_id not in already_in_previous_feed and event_id not in fresh_ids:
            fresh.append(change)
            fresh_ids.append(event_id)

    if not fresh:
        print("No unannounced PvE, PvP or PvP Season changes.")
        return

    mode_names = {"pve": "PvE", "regular": "PvP", "pvp-season": "PvP Season"}
    embeds = []
    for mode in ("pve", "regular", "pvp-season"):
        mode_changes = [x for x in fresh if x.get("mode") == mode]
        if not mode_changes:
            continue
        counts = Counter(CATEGORY_NAMES.get(str(x.get("source")), "Other") for x in mode_changes)
        breakdown = " · ".join(f"{name}: {count}" for name, count in sorted(counts.items()))
        scan_time = max(int(x.get("time", 0)) for x in mode_changes)
        report_url = f"{BASE}/game-change-batch.html?time={scan_time}&mode={mode}"
        embed = {
            "title": f"EFT Updates — {mode_names[mode]}",
            "description": f"**{len(mode_changes)}** new {mode_names[mode]} changes detected. [View {mode_names[mode]} changes]({report_url})",
            "color": 0xA855D8 if mode == "pve" else (0x2D8CFF if mode == "regular" else 0xE0A52B),
        }
        if breakdown:
            embed["footer"] = {"text": breakdown[:2048]}
        embeds.append(embed)

    payload = {
        "username": "TarkovInfo",
        "embeds": embeds,
        "allowed_mentions": {"parse": []}
    }
    request = urllib.request.Request(
        WEBHOOK,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": "TarkovInfo-Mode-Discord-Notifier/2.0"},
        method="POST"
    )
    with urllib.request.urlopen(request, timeout=20) as response:
        if response.status not in (200, 204):
            raise SystemExit(f"Discord webhook returned unexpected HTTP status {response.status}.")

    sent.update(already_in_previous_feed)
    sent.update(fresh_ids)
    SENT.parent.mkdir(parents=True, exist_ok=True)
    SENT.write_text(json.dumps({"sent": sorted(sent)}, separators=(",", ":")), encoding="utf-8")
    print("Sent separate mode embeds: " + ", ".join(f"{mode_names[m]} {sum(1 for x in fresh if x.get('mode') == m)}" for m in ("pve", "regular", "pvp-season") if any(x.get("mode") == m for x in fresh)))

if __name__ == "__main__":
    main()
