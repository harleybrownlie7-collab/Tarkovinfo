#!/usr/bin/env python3
"""Create one clearly labelled synthetic PvE test change when its trigger token changes."""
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
        "name": "TEST ONLY — PvE Spawn Rate Notification",
        "field": "Boss Spawn Chance",
        "summary": "TEST ONLY: Simulated PvE spawn-rate change from 15% to 25%. This is a pipeline test, not a real Escape from Tarkov game update.",
        "before": "15%",
        "after": "25%",
        "test": True,
    }
    change["page"] = monitor.create_change_page(change)
    payload = json.loads(FEED.read_text(encoding="utf-8")) if FEED.exists() else {"changes": []}
    payload["changes"] = [change] + payload.get("changes", [])
    payload["last_scan_changes"] = int(payload.get("last_scan_changes", 0))
    FEED.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    LAST.write_text(token, encoding="utf-8")
    print("Created test-only PvE detail page and feed entry: " + change["page"])

if __name__ == "__main__":
    main()
