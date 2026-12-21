#!/usr/bin/env python3
"""Send one compact PvE summary, deduplicated across workflow runs."""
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
    already_in_previous_feed = {fingerprint(x) for x in before_feed.get("changes", []) if x.get("mode") == "pve" and x.get("page") and not x.get("test") and not str(x.get("name", "")).startswith("TEST ONLY")}
    fresh = []
    fresh_ids = []
    for change in feed.get("changes", []):
        # Synthetic test records must never generate public Discord alerts.
        if change.get("test") or str(change.get("name", "")).startswith("TEST ONLY"):
            continue
        if change.get("mode") != "pve" or not change.get("page"):
            continue
        event_id = fingerprint(change)
        if event_id not in sent and event_id not in already_in_previous_feed and event_id not in fresh_ids:
            fresh.append(change)
            fresh_ids.append(event_id)

    if not fresh:
        print("No unannounced PvE changes.")
        return

    counts = Counter(CATEGORY_NAMES.get(str(x.get("source")), "Other") for x in fresh)
    breakdown = " · ".join(f"{name}: {count}" for name, count in sorted(counts.items()))
    embed = {
        "title": "EFT Updates — PvE",
        "description": f"**{len(fresh)}** new changes detected. [View changes]({BASE}/changes.html)",
        "color": 0xA855D8,
    }
    if breakdown:
        embed["footer"] = {"text": breakdown[:2048]}
    payload = {
        "username": "TarkovInfo",
        "embeds": [embed],
        "allowed_mentions": {"parse": []}
    }
    request = urllib.request.Request(
        WEBHOOK,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": "TarkovInfo-PvE-Discord-Notifier/1.4"},
        method="POST"
    )
    with urllib.request.urlopen(request, timeout=20) as response:
        if response.status not in (200, 204):
            raise SystemExit(f"Discord webhook returned unexpected HTTP status {response.status}.")

    # Persist only after Discord confirms acceptance. The workflow commits this
    # file so later scheduled runs retain the sent-event ledger.
    # Also remember the previous feed baseline so old history is never sent\n    # as if it were newly detected when the ledger is first created.\n    sent.update(already_in_previous_feed)\n    sent.update(fresh_ids)
    SENT.parent.mkdir(parents=True, exist_ok=True)
    SENT.write_text(json.dumps({"sent": sorted(sent)}, separators=(",", ":")), encoding="utf-8")
    print(f"Sent one PvE summary for {len(fresh)} new change(s); recorded {len(fresh_ids)} event IDs.")


if __name__ == "__main__":
    main()
