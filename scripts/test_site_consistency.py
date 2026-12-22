#!/usr/bin/env python3
"""Check that TarkovInfo database pages share the same working navigation shell."""
from __future__ import annotations
from html.parser import HTMLParser
from pathlib import Path
import json

ROOT = Path(__file__).resolve().parents[1]
PAGES = [
    "ammo.html", "barters.html", "bosses.html", "changes.html", "crafts.html",
    "extracts.html", "figurines.html", "flea.html", "guides.html", "gun-builder.html",
    "hideout.html", "items.html", "keys.html", "loot.html", "maps.html", "news.html",
    "patch-notes.html", "quests.html",
]

class NavigationParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.in_nav = False
        self.in_links = False
        self.links: list[str] = []
    def handle_starttag(self, tag: str, attrs) -> None:
        values = dict(attrs)
        if tag == "nav" and "nav" in values.get("class", "").split():
            self.in_nav = True
        if self.in_nav and tag == "div" and "navlinks" in values.get("class", "").split():
            self.in_links = True
        if self.in_links and tag == "a" and values.get("href"):
            self.links.append(values["href"])
    def handle_endtag(self, tag: str) -> None:
        if tag == "div" and self.in_links:
            self.in_links = False
        if tag == "nav":
            self.in_nav = False
            self.in_links = False

def require(condition: bool, message: str) -> None:
    if not condition:
        raise SystemExit("FAIL: " + message)
    print("PASS: " + message)

reference: list[str] | None = None
for page in PAGES:
    path = ROOT / page
    require(path.is_file(), f"{page} exists")
    content = path.read_text(encoding="utf-8")
    parser = NavigationParser()
    parser.feed(content)
    require(bool(parser.links), f"{page} has a site navigation")
    require("layout-consistency.css" in content, f"{page} loads shared layout styles")
    require("nav-collapse.js" in content, f"{page} loads the shared collapse control")
    require(content.count("<script") == content.count("</script>"), f"{page} has balanced script tags")
    if reference is None:
        reference = parser.links
    else:
        require(parser.links == reference, f"{page} navigation matches the site-wide link order")
    for href in parser.links:
        if href.startswith(("https://", "http://", "mailto:", "#")):
            continue
        target = (ROOT / href.split("#", 1)[0].split("?", 1)[0]).resolve()
        require(target.is_relative_to(ROOT.resolve()) and target.is_file(), f"{page} navigation target {href} exists")

gun_builder = (ROOT / "gun-builder.html").read_text(encoding="utf-8")
for marker, description in [
    ("function renderWeapons()", "Gun Builder renders the weapon catalogue"),
    ("function renderBuild()", "Gun Builder renders compatible attachment slots"),
    ("fetchItems();", "Gun Builder loads its weapon catalogue on startup"),
    ('$("copy")?.addEventListener', "Gun Builder build-copy control is wired"),
    ('$("reset")?.addEventListener', "Gun Builder reset control is wired"),
]:
    require(marker in gun_builder, description)


map_config = json.loads((ROOT / "map-config.json").read_text(encoding="utf-8"))
map_viewer = (ROOT / "map-viewer.js").read_text(encoding="utf-8")
for map_key, config in map_config.get("maps", {}).items():
    require(bool(config.get("tilePath") or config.get("svgPath")),
            f"{map_key} has a configured map-artwork source")
require('if(!Object.keys(bases).some(name=>name.startsWith("Vector map ·"))) bases["Detailed map"].addTo(map);' in map_viewer,
        "map viewer displays detailed tiles whenever vector artwork is unavailable")
require('overlays[names[key]]=group;' in map_viewer,
        "all marker category controls are registered even when a map has no markers")
require('markerCounts=addLiveMarkers(record||{' in map_viewer,
        "maps without a live API record still receive the full marker category menu")
require('data/boss-spawn-markers.json' in map_viewer and 'staticBossPoints' in map_viewer,
        "verified static boss spawn coordinates supplement missing live boss markers")
boss_marker_data = json.loads((ROOT / "data/boss-spawn-markers.json").read_text(encoding="utf-8"))
require(len(boss_marker_data["maps"].get("icebreaker", [])) > 0,
        "Icebreaker has verified boss spawn coordinates")
map_key_aliases = {"the-lab": "thelab", "streets-of-tarkov": "streetsoftarkov", "ground-zero": "groundzero"}
expected_boss_map_keys = {map_key_aliases.get(key, key.replace("-", "")) for key in map_config["maps"]}
require(expected_boss_map_keys == set(boss_marker_data["maps"]),
        "boss spawn dataset explicitly covers every configured map, including maps with no verified pins")
require(all(all(key in marker for key in ("bossName", "locationName", "x", "y", "z"))
            for rows in boss_marker_data["maps"].values() for marker in rows),
        "every static boss marker has a named boss, location and 3D coordinates")
require(map_config["maps"]["icebreaker"].get("tilePath", "").startswith("https://maps.tarkov.dev/icebreaker/"),
        "Icebreaker uses the current official interactive-map tile source")

flea_page = (ROOT / "flea.html").read_text(encoding="utf-8")
flea_api = (ROOT / "functions/api/flea/[[path]].js").read_text(encoding="utf-8")
require('value===null||value===undefined||value===""' in flea_page,
        "items without a verified 24-hour comparison are excluded instead of being shown as 0% movers")
require('change24hPercent' in flea_page and 'load24hAnalysis' in flea_page,
        "Flea Market applies the real 24-hour comparison feed")
require('.slice(0,100)' in flea_api,
        "24-hour analysis checks a wider 100-item candidate set in each direction")
require('path === "/api/flea/analysis"' in flea_api,
        "Flea Market exposes its historical 24-hour analysis endpoint")

print("All TarkovInfo navigation, map artwork and market checks passed.")
