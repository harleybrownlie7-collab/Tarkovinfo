#!/usr/bin/env python3
"""Refresh homepage Tarkov build/season status from official announcement feeds."""
import json
import re
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

STATUS = Path("data/tarkov-status.json")
STEAM_NEWS = "https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=3932890&count=100&maxlength=0"
FEEDS = [Path("data/tarkov-posts.json"), Path("data/nikita-posts.json")]
UA = "TarkovInfoStatusBot/1.0 (+https://tarkovinfo.pages.dev)"


def get_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as response:
        return json.loads(response.read().decode("utf-8", errors="replace"))


def version_tuple(value):
    return tuple(int(part) for part in value.split("."))


def main():
    status = json.loads(STATUS.read_text(encoding="utf-8"))
    changed = False

    # Steam's official app news is the source for numbered public patch announcements.
    try:
        news = get_json(STEAM_NEWS).get("appnews", {}).get("newsitems", [])
        candidates = []
        for item in news:
            title = item.get("title") or ""
            match = re.search(r"\\bPatch\\s+(\\d+(?:\\.\\d+)+)\\b", title, re.I)
            if match:
                candidates.append((version_tuple(match.group(1)), match.group(1), int(item.get("date") or 0)))
        if candidates:
            newest = max(candidates, key=lambda row: (row[0], row[2]))[1]
            if version_tuple(newest) > version_tuple(status.get("build", "0")):
                status["build"] = newest
                status["build_source"] = "Steam official announcements"
                changed = True
    except Exception as exc:
        print(f"Steam announcement check unavailable; retaining last known build: {exc}")

    # Read cached official timelines refreshed by the existing 30-minute social-feed workflow.
    posts = []
    for path in FEEDS:
        try:
            payload = json.loads(path.read_text(encoding="utf-8"))
            posts.extend(payload.get("posts", []))
        except (OSError, json.JSONDecodeError):
            pass
    posts.sort(key=lambda post: post.get("published", ""), reverse=True)

    for post in posts:
        text = post.get("text") or ""
        normalized = re.sub(r"\\s+", " ", text).lower()
        # Only switch to active when an official account explicitly says the season is live/started.
        if ("untarcontrol" in normalized or "untar control" in normalized) and re.search(
            r"\\b(season\\s*2|second season)\\b.{0,100}\\b(live|started|launched|underway)\\b|"
            r"\\b(live|started|launched|underway)\\b.{0,100}\\b(season\\s*2|untarcontrol|untar control)\\b",
            normalized,
        ):
            if status.get("season_state") != "active":
                status["season_name"] = "UNTAR Control"
                status["season_state"] = "active"
                status["season_target_date"] = ""
                status["season_note"] = "Season is live"
                status["season_source"] = post.get("url", "Official Tarkov social feed")
                changed = True
            break

    if changed:
        status["updated_at"] = datetime.now(timezone.utc).isoformat()
        STATUS.write_text(json.dumps(status, ensure_ascii=False, indent=2) + "\\n", encoding="utf-8")
        print("Homepage Tarkov status updated.")
    else:
        print("No new official build or season status; cached values retained.")


if __name__ == "__main__":
    main()
