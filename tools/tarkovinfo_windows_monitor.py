#!/usr/bin/env python3
"""Read-only Tarkov install monitor. Publishes file metadata and safe text diffs."""
import base64, difflib, hashlib, json, os, re, time, urllib.error, urllib.request
from pathlib import Path

API = "https://api.github.com"
REPO = os.environ.get("TARKOVINFO_REPO", "harleybrownlie7-collab/Tarkovinfo")
BRANCH = os.environ.get("TARKOVINFO_BRANCH", "main")
TOKEN = os.environ.get("TARKOVINFO_TOKEN", "")
GAME_DIR = Path(os.environ.get("TARKOV_GAME_DIR", "")).expanduser()
STATE = Path(os.environ.get("LOCALAPPDATA", str(Path.home()))) / "TarkovInfoMonitor" / "baseline.json"
REMOTE_PATH = "data/local-game-file-changes.json"
POLL_SECONDS = int(os.environ.get("TARKOV_POLL_SECONDS", "60"))
MAX_EVENTS = 500
MAX_TEXT_BYTES = 256 * 1024
MAX_DIFF_LINES = 240
MAX_DIFF_CHARS = 18000
TEXT_SUFFIXES = {".json", ".txt", ".ini", ".xml", ".yaml", ".yml", ".cfg"}
SKIP_DIRS = {"logs", "crashdumps", "screenshots", "cache", "temp", ".git"}
SKIP_SUFFIXES = {".log", ".tmp", ".dmp", ".assets", ".bundle", ".dll", ".exe", ".dat", ".resource"}
# Browser/CEF diagnostics are runtime noise, not Tarkov content changes.
SKIP_NAMES = {"log-chromium.txt"}

def is_ignored_file(name):
    parts = Path(str(name)).parts
    # Numbered Unity level bundles are opaque scene assets, not readable gameplay updates.
    unity_level = any(re.fullmatch(r'level\d+', Path(part).stem, re.I) for part in parts)
    return (Path(str(name)).name.lower() in SKIP_NAMES or unity_level or
            any(part.lower() in SKIP_DIRS for part in parts[:-1]) or
            Path(str(name)).suffix.lower() in SKIP_SUFFIXES)

def request(url, method="GET", payload=None):
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "TarkovInfo-Windows-Monitor"}
    if TOKEN: headers["Authorization"] = "Bearer " + TOKEN
    data = None if payload is None else json.dumps(payload).encode()
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=30) as response:
        raw = response.read()
        return json.loads(raw) if raw else {}

def file_index():
    result = {}
    for path in GAME_DIR.rglob("*"):
        try:
            if not path.is_file() or is_ignored_file(path.relative_to(GAME_DIR).as_posix()):
                continue
            stat = path.stat()
            rel = path.relative_to(GAME_DIR).as_posix()
            result[rel] = {"size": stat.st_size, "mtime_ns": stat.st_mtime_ns}
        except (OSError, ValueError):
            continue
    return result

def sha256_file(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()

def read_text_snapshot(path):
    if path.suffix.lower() not in TEXT_SUFFIXES:
        return None
    try:
        raw = path.read_bytes()
        if len(raw) > MAX_TEXT_BYTES or b"\x00" in raw:
            return None
        return raw.decode("utf-8-sig")
    except (OSError, UnicodeDecodeError):
        return None

def make_diff(old_text, new_text, name):
    old_lines = old_text.splitlines()
    new_lines = new_text.splitlines()
    lines = list(difflib.unified_diff(
        old_lines, new_lines,
        fromfile="Before: " + name,
        tofile="After: " + name,
        lineterm=""
    ))
    if not lines:
        return None
    truncated = len(lines) > MAX_DIFF_LINES
    result = "\n".join(lines[:MAX_DIFF_LINES])
    if truncated:
        result += "\n... diff truncated ..."
    if len(result) > MAX_DIFF_CHARS:
        result = result[:MAX_DIFF_CHARS] + "\n... diff truncated ..."
    return result

def load_state():
    try: return json.loads(STATE.read_text(encoding="utf-8"))
    except (OSError, ValueError): return None

def save_state(index):
    STATE.parent.mkdir(parents=True, exist_ok=True)
    STATE.write_text(json.dumps(index, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")

def remote_feed():
    url = f"{API}/repos/{REPO}/contents/{REMOTE_PATH}?ref={BRANCH}"
    try:
        obj = request(url)
        content = base64.b64decode(obj["content"]).decode("utf-8")
        return json.loads(content), obj["sha"]
    except urllib.error.HTTPError as exc:
        if exc.code == 404: return {"changes": []}, None
        raise

def publish(events):
    feed, sha = remote_feed()
    # Publish every detected add/modify/remove event. Text diffs are attached
    # when safe and readable; binary/unsupported files remain metadata-only.
    history = [event for event in events + feed.get("changes", [])
               if not is_ignored_file(event.get("name", "")) and event.get("summary")]
    feed = {"updated_at": int(time.time()), "source": "Windows Tarkov installation monitor", "metadata_only": False, "changes": history[:MAX_EVENTS]}
    content = base64.b64encode(json.dumps(feed, ensure_ascii=False, separators=(",", ":")).encode()).decode()
    payload = {"message": "Update local Tarkov game-file change report", "content": content, "branch": BRANCH}
    if sha: payload["sha"] = sha
    request(f"{API}/repos/{REPO}/contents/{REMOTE_PATH}", "PUT", payload)

def scan():
    current = file_index()
    previous = load_state()
    if previous is None:
        # Establish hashes and text snapshots without publishing the initial install.
        for name, meta in current.items():
            path = GAME_DIR.joinpath(*name.split("/"))
            try:
                meta["sha256"] = sha256_file(path)
                snapshot = read_text_snapshot(path)
                if snapshot is not None: meta["text_snapshot"] = snapshot
            except OSError:
                continue
        save_state(current)
        print(f"Baseline created for {len(current)} files. No initial changes published.")
        return

    events = []
    now = int(time.time())
    for name, meta in current.items():
        old = previous.get(name)
        path = GAME_DIR.joinpath(*name.split("/"))
        if old is None:
            try:
                meta["sha256"] = sha256_file(path)
                snapshot = read_text_snapshot(path)
                if snapshot is not None: meta["text_snapshot"] = snapshot
            except OSError:
                snapshot = None
            event = {"time": now, "kind": "ADDED", "name": name, "summary": "New game file detected.", "before_size": 0, "after_size": meta["size"]}
            if snapshot is not None:
                diff = make_diff("", snapshot, name)
                if diff:
                    event["diff"] = diff
                    event["diff_format"] = "unified"
            events.append(event)
        elif old.get("size") != meta["size"] or old.get("mtime_ns") != meta["mtime_ns"]:
            try: digest = sha256_file(path)
            except OSError: continue
            if old.get("sha256") != digest:
                event = {"time": now, "kind": "MODIFIED", "name": name, "summary": "Game file contents changed; file metadata is shown when a text diff is unavailable.", "before_size": old.get("size"), "after_size": meta["size"], "sha256": digest}
                new_snapshot = read_text_snapshot(path)
                old_snapshot = old.get("text_snapshot")
                if old_snapshot is not None and new_snapshot is not None:
                    diff = make_diff(old_snapshot, new_snapshot, name)
                    if diff:
                        event["diff"] = diff
                        event["diff_format"] = "unified"
                        event["summary"] = "Text file contents changed; showing the actual line-by-line difference."
                events.append(event)
                meta["sha256"] = digest
                if new_snapshot is not None: meta["text_snapshot"] = new_snapshot
            else:
                meta["sha256"] = digest
                if old.get("text_snapshot") is not None: meta["text_snapshot"] = old["text_snapshot"]
        else:
            if old.get("sha256"): meta["sha256"] = old["sha256"]
            if old.get("text_snapshot") is not None:
                meta["text_snapshot"] = old["text_snapshot"]
            else:
                snapshot = read_text_snapshot(path)
                if snapshot is not None: meta["text_snapshot"] = snapshot

    for name, old in previous.items():
        if name not in current and not is_ignored_file(name):
            event = {"time": now, "kind": "REMOVED", "name": name, "summary": "Game file removed.", "before_size": old.get("size"), "after_size": 0}
            old_snapshot = old.get("text_snapshot")
            if old_snapshot is not None:
                diff = make_diff(old_snapshot, "", name)
                if diff:
                    event["diff"] = diff
                    event["diff_format"] = "unified"
            events.append(event)

    if events:
        # Publish before advancing the baseline. If GitHub is unavailable, the
        # old baseline remains so the same changes are retried on the next scan.
        publish(events)
        save_state(current)
        readable = sum(bool(event.get("diff")) for event in events)
        print(f"Detected {len(events)} reportable game-file change(s) ({readable} with readable text diffs).")
    else:
        save_state(current)
        print("No file changes detected.")

def main():
    if not TOKEN:
        raise SystemExit("Set TARKOVINFO_TOKEN in your environment; never put the token in this script.")
    if not GAME_DIR.is_dir():
        raise SystemExit("Set TARKOV_GAME_DIR to your actual EscapeFromTarkov installation folder.")
    print(f"Watching Tarkov folder: {GAME_DIR}")
    print("Text diffs enabled for JSON, TXT, INI, XML, YAML, YML and CFG files (up to 256 KB each).")
    while True:
        try: scan()
        except Exception as exc: print(f"Monitor error: {exc}")
        time.sleep(POLL_SECONDS)

if __name__ == "__main__": main()
