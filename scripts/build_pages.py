#!/usr/bin/env python3
"""Prepare a Cloudflare Pages output folder without uploading the full change archive.

The repository retains every generated game-change detail page. Pages only receives
the site itself plus detail pages currently referenced by the public change feed.
"""
from __future__ import annotations

import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "dist"
EXCLUDED = {
    ".git",
    ".github",
    "__pycache__",
    "dist",
    "functions",  # Pages discovers Functions from the repository root.
    "game-changes",  # Archive is copied selectively from the active feed below.
    "migrations",
    "node_modules",
    "scripts",
    "tools",
    ".wrangler",
}

def main() -> None:
    if OUTPUT.exists():
        shutil.rmtree(OUTPUT)
    OUTPUT.mkdir(parents=True)

    for source in ROOT.iterdir():
        if source.name in EXCLUDED or source.name.startswith(".git"):
            continue
        target = OUTPUT / source.name
        if source.is_dir():
            shutil.copytree(source, target)
        elif source.is_file():
            shutil.copy2(source, target)

    feed_path = ROOT / "data" / "tarkov-game-changes.json"
    if not feed_path.exists():
        print("No game-change feed found; publishing the site without archived detail pages.")
        return

    try:
        feed = json.loads(feed_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise SystemExit(f"Cannot read game-change feed: {exc}") from exc

    copied = set()
    for change in feed.get("changes", []):
        page = change.get("page") if isinstance(change, dict) else None
        if not isinstance(page, str):
            continue
        relative = Path(page)
        if relative.is_absolute() or ".." in relative.parts or relative.parts[:1] != ("game-changes",):
            print(f"Skipping unsafe detail-page path: {page}")
            continue
        source = ROOT / relative
        if not source.is_file():
            print(f"Referenced detail page is missing: {page}")
            continue
        target = OUTPUT / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target)
        copied.add(relative.as_posix())

    print(f"Prepared Cloudflare Pages output at {OUTPUT}")
    print(f"Copied {len(copied)} active game-change detail pages.")

if __name__ == "__main__":
    main()
