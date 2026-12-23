#!/usr/bin/env python3
"""Regression checks for the Behind Enemy Lines campaign and save system."""
from __future__ import annotations
import re
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GAME = (ROOT / "story-game.html").read_text(encoding="utf-8")
API = (ROOT / "functions/api/game/[[path]].js").read_text(encoding="utf-8")
SQL = (ROOT / "migrations/0001_game_accounts.sql").read_text(encoding="utf-8")

def require(condition: bool, message: str) -> None:
    if not condition:
        raise SystemExit("FAIL: " + message)
    print("PASS: " + message)

scripts = re.findall(r"<script>([\s\S]*?)</script>", GAME)
require(len(scripts) == 1, "exactly one inline game script exists")
with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8", delete=False) as handle:
    handle.write(scripts[0])
    js_path = Path(handle.name)
try:
    result = subprocess.run(["node", "--check", str(js_path)], text=True, capture_output=True)
    require(result.returncode == 0, "game JavaScript passes Node syntax validation" + (": " + result.stderr.strip() if result.returncode else ""))
finally:
    js_path.unlink(missing_ok=True)

scene_keys = set(re.findall(r"(?:^|[,{]\s*)([a-z][a-z0-9]+):\{label:", GAME))
scene_targets = set(re.findall(r'g\.scene\s*=\s*["\']([a-z0-9]+)["\']', GAME))
missing = sorted(scene_targets - scene_keys)
require(bool(scene_keys), "story scene registry is present")
require(not missing, "all literal scene transitions resolve" + (": " + ", ".join(missing) if missing else ""))

maps = ["Customs", "Factory", "Woods", "Interchange", "Shoreline", "Reserve", "Lighthouse", "Labs"]
for name in ["MAP_RAID_ROUTES", "MAP_RAID_LOOT", "MAP_ENCOUNTERS"]:
    start = GAME.find("const " + name + "=")
    require(start >= 0, name + " data exists")
    brace = GAME.find("{", start)
    depth = 0
    quote = None
    escaped = False
    end = None
    for index in range(brace, len(GAME)):
        char = GAME[index]
        if quote:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == quote:
                quote = None
            continue
        if char in "\"'":
            quote = char
        elif char == "{":
            depth += 1
        elif char == "}":
            depth -= 1
            if depth == 0:
                end = index + 1
                break
    body = GAME[brace:end] if end else ""
    keys = set(re.findall(r"(?:^|[,\n])\s*([A-Za-z][A-Za-z0-9]*):\s*\[", body))
    absent = sorted(set(maps) - keys)
    require(not absent, name + " covers all eight maps" + (": " + ", ".join(absent) if absent else ""))

story_maps = re.search(r"STORY_MAPS=\[(.*?)\];", GAME, re.S)
require(bool(story_maps), "story map unlock table exists")
unlock_levels = [int(x) for x in re.findall(r'\["[A-Za-z]+",([0-9]+),', story_maps.group(1))]
require(unlock_levels == [1, 1, 2, 3, 4, 5, 6, 7], "map unlocks follow the campaign progression")
for scene in ["wake", "dorms", "interchange", "reserve", "lighthouse", "labs", "labsarchive", "labsending", "escapeending", "borderfailed"]:
    require(re.search(r"(?:^|[,{]\s*)" + re.escape(scene) + r":\{label:", GAME) is not None, scene + " campaign scene exists")

# Chapter two is a milestone, not the end of the six-chapter campaign.
require(GAME.count("g.flags.chapterTwoComplete=true") == 3, "all three Chapter 2 outcomes mark only Chapter 2 complete")
require(GAME.count("g.flags.campaignComplete=true;g.flags.permanentlyEscaped=true") == 3, "only the three final escape endings complete the campaign")
require('g.flags.campaignComplete=true;g.scene="campaignend"' not in GAME, "Chapter 2 cannot prematurely complete the full campaign")
require("missionHistory:[]" in GAME, "new campaigns initialise an empty mission history")
require("x.flags.missionHistory=Array.isArray(x.flags.missionHistory)?x.flags.missionHistory:[]" in GAME, "older cloud saves safely initialise mission history")
require("function recordCampaignMission(chapter,ending)" in GAME and "g.flags.missionHistory.some(x=>Number(x.chapter)===n)" in GAME, "campaign mission history records each chapter at most once")
require("if((Number(g.chapter)||1)>chapterBefore)recordCampaignMission(chapterBefore)" in GAME, "chapter transitions record the completed chapter")
require('recordCampaignMission(chapterBefore,"ESCAPED")' in GAME, "final escape is recorded in mission history")
require("missionLog+" in GAME and "MISSION HISTORY" in GAME, "campaign page displays completed mission history")


require('g.inventory=g.inventory.filter(x=>!["medcase","medrecords","drive"].includes(x.id));g.stash=g.stash.filter(x=>!["medcase","medrecords","drive"].includes(x.id))' in GAME, "Therapist hand-in removes Chapter 2 evidence from inventory and stash")
require('g.inventory=g.inventory.filter(x=>x.id!=="drive");g.stash=g.stash.filter(x=>x.id!=="drive")' in GAME, "Skier sale and evidence destruction remove the drive from inventory and stash")
require('but "+enemy+" is still fighting and returns fire.","bad");return false}damage(baseDamage)' in GAME, "non-lethal hits do not count as defeated enemies or grant kill-only rewards")
require('g.raidCombatants={};g.raidEncounters={};g.raidEncounterHistory=[];g.raidPaths={};g.raidMission=null;g.raidContract=null;g.raidCover=false;g.raidStealth=false;g.raidIntelFlags={}' in GAME, "death clears active raid combat, encounter, route and objective state")
require('g.raidIntelFlags.cacheSpotted=true' in GAME and 'const markedCache=action==="cache"&&g.raidIntelFlags.cacheSpotted' in GAME and '(markedCache?.3:0)' in GAME, "scouting marks a cache and improves the next cache search")
require('const technicalBypass=action==="intel"&&g.raidIntelFlags.powerBypass' in GAME and 'if(technicalBypass)g.raidIntelFlags.powerBypass=false' in GAME, "technical bypass intel improves and is consumed by the next technical search")
require('g.raidStealth=true;g.raidAreaIntel="SCOUTING REPORT — No immediate movement.' in GAME, "successful scouting prepares a quieter next movement")
require('function localKey(){return SAVE_KEY}' in GAME and 'localStorage.setItem(localKey(),JSON.stringify(g))' in GAME, "campaign saves use one browser-local storage key")
require('function save(){saveLocal()}' in GAME, "automatic game saves write locally without cloud sync")
require('function initLocal(){const existing=load();g=normalise(existing||initial())' in GAME and 'loadTarkovItemImages();initLocal()' in GAME, "game starts directly from the browser save without account authentication")
require('function exportSave()' in GAME and 'behind-enemy-lines-save-' in GAME, "campaign backups can be exported as JSON")
require('async function importSaveFile(file)' in GAME and 'function importLegacyCloudSave()' in GAME, "JSON backups and one-time legacy cloud saves can be imported")
require('SAVED IN THIS BROWSER' in GAME and 'LOCAL SAVE ENABLED' in GAME, "save status and interface identify browser-local storage")
require('g.flags.finalEnding==="PROFIT"||g.cash>=200000||g.flags.surfaceRouteReady' in GAME, "all three escape route conditions remain available")
require('&&!g.flags.surfaceRouteReady)g.cash-=200000' in GAME, "prepared surface route does not create negative cash")

for table in ["game_users", "game_sessions", "game_saves", "game_auth_limits"]:
    require(re.search(r"CREATE TABLE IF NOT EXISTS\s+" + table + r"\b", SQL, re.I) is not None, "D1 migration creates " + table)
for route in ["/api/game/register", "/api/game/login", "/api/game/logout", "/api/game/me", "/api/game/state"]:
    require(route.split("/")[-1] in API, "account API supports " + route)
require("validateState(state)" in API and "state.stash" in API, "API validates per-player campaign and stash saves")

require("g.raidNode=spawnNode;g.raidRouteStep=1" in GAME, "raid starts at the selected spawn node so routes, searches and objectives use the correct location")
require("g.raidNode=0;g.raidRouteStep=1;consumeCarriedAmmo();log(\"MAIN STORY DEPLOYMENT" in GAME, "main story missions retain their own defined starting node")
require(re.search(r"if\(addItem\(\{\.\.\.item,qty:item\.qty\|\|1\}\)\)\{awardXP\(35,\"found route cache\"\);log\(", GAME) is not None, "route cache rewards only count when loot fits in the backpack")
require(re.search(r"if\(addItem\(\{\.\.\.item,qty:1\}\)\)\{awardXP\(40,\"helped a stranded operator\"\);log\(", GAME) is not None, "stranded operator rewards only count when loot fits in the backpack")
require("if(addItem({...reward,qty:1})){g.raidAreaIntel=" in GAME, "distress-call reward and XP require successful item recovery")
require("function raidEncounterKey(){return g.raidActive?raidMapName()+\":node:\"+Number(g.raidNode||0):g.scene}" in GAME and "const key=raidEncounterKey(),encounter=g.raidEncounters&&g.raidEncounters[key]" in GAME, "each visited raid node tracks and resolves its own encounter")
require("scene:\"customscache\"" in GAME and "scene:\"labmedical\"" not in GAME[GAME.find("const RAID_NODE_SPECIAL_ACTIONS="):GAME.find("const RAID_EXTRACTION_NODES=")], "Customs special action stays on Customs instead of jumping into Labs")
print("All Behind Enemy Lines regression checks passed.")
