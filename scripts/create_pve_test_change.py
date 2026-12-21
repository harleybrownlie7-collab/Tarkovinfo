#!/usr/bin/env python3
"""Create a clearly labelled end-to-end PvE boss spawn-rate test."""
import importlib.util
import json
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TRIGGER = ROOT / "data" / "trigger-pve-test.txt"
LAST = ROOT / "data" / "pve-test-last-token.txt"
FEED = ROOT / "data" / "tarkov-game-changes.json"

def main():
    token = TRIGGER.read_text(encoding="utf-8").strip()
    if not token:
        print("PvE test trigger is empty; no test generated.")
        return
    if LAST.exists() and LAST.read_text(encoding="utf-8").strip() == token:
        print("This PvE test trigger was already processed.")
        return

    spec = importlib.util.spec_from_file_location("tarkov_monitor", ROOT / "scripts" / "monitor_tarkov_changes.py")
    monitor = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(monitor)

    now = int(time.time())
    change = {
        "time": now,
        "mode": "pve",
        "source": "maps",
        "kind": "MODIFIED",
        "name": "TEST ONLY — All PvE Boss Spawn Rates",
        "field": "Boss Spawn Chance",
        "summary": "TEST ONLY: Simulated change showing ALL PvE bosses changing to a 50% spawn rate. This is a notification pipeline test, NOT a real Escape from Tarkov update.",
        "before": "Previous rates (simulated)",
        "after": "50% for all bosses (simulated)",
        "test": True,
    }
    change["page"] = monitor.create_change_page(change)
    payload = json.loads(FEED.read_text(encoding="utf-8")) if FEED.exists() else {"changes": []}
    payload["changes"] = [change] + [x for x in payload.get("changes", []) if not x.get("test")]
    payload["last_scan_changes"] = int(payload.get("last_scan_changes", 0))
    FEED.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    LAST.write_text(token, encoding="utf-8")
    print("Created test-only all-bosses 50% PvE detail page and feed entry: " + change["page"])

if __name__ == "__main__":
    main()
