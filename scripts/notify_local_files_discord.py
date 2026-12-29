#!/usr/bin/env python3
"""Send one compact Discord summary for new local Tarkov file changes."""
import hashlib
import json
import os
import urllib.request
from pathlib import Path

WEBHOOK = os.environ.get("TARKOV_PVE_DISCORD_WEBHOOK", "").strip()
FEED = Path(os.environ.get("LOCAL_FEED", "data/local-game-file-changes.json"))
SENT = Path(os.environ.get("SENT_LOCAL_FILE_CHANGES", "data/local-files-discord-sent.json"))
BASE = os.environ.get("SITE_BASE_URL", "https://tarkovinfo.pages.dev").rstrip("/")

def load(path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default

def fingerprint(change):
    stable = {k: change.get(k) for k in ("kind", "name", "summary", "before_size", "after_size", "sha256", "diff")}
    raw = json.dumps(stable, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()

def main():
    if not WEBHOOK:
        raise SystemExit("TARKOV_PVE_DISCORD_WEBHOOK is missing.")
    feed = load(FEED, {"changes": []})
    ledger = load(SENT, {"sent": []})
    sent = set(ledger.get("sent", []))
    fresh, ids = [], []
    for change in feed.get("changes", []):
        name = str(change.get("name", "")).replace("\\", "/").lower()
        suffix = Path(name).suffix.lower()
        if (name.endswith("/log-chromium.txt") or name == "log-chromium.txt" or
                suffix in {".assets", ".bundle", ".dll", ".exe", ".dat", ".resource"} or
                not change.get("diff")):
            continue
        event_id = fingerprint(change)
        if event_id not in sent and event_id not in ids:
            fresh.append(change)
            ids.append(event_id)
    if not fresh:
        print("No unannounced local file changes.")
        return
    counts = {}
    for item in fresh:
        kind = str(item.get("kind", "CHANGED")).upper()
        counts[kind] = counts.get(kind, 0) + 1
    breakdown = " · ".join(f"{kind}: {count}" for kind, count in sorted(counts.items()))
    embed = {
        "title": "EFT Local File Updates",
        "description": f"**{len(fresh)}** new game-file change(s) detected. [View changes]({BASE}/changes.html)",
        "color": 0x4B9BD8,
        "footer": {"text": breakdown[:2048]},
    }
    payload = {"username": "TarkovInfo", "embeds": [embed], "allowed_mentions": {"parse": []}}
    req = urllib.request.Request(
        WEBHOOK, data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": "TarkovInfo-Local-File-Notifier/1.0"},
        method="POST"
    )
    with urllib.request.urlopen(req, timeout=20) as response:
        if response.status not in (200, 204):
            raise SystemExit(f"Discord returned HTTP {response.status}.")
    sent.update(ids)
    SENT.parent.mkdir(parents=True, exist_ok=True)
    SENT.write_text(json.dumps({"sent": sorted(sent)}, separators=(",", ":")), encoding="utf-8")
    print(f"Sent one local-file summary for {len(fresh)} change(s).")

if __name__ == "__main__":
    main()
