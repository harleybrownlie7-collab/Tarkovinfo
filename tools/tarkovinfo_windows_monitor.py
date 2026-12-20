#!/usr/bin/env python3
"""Read-only Tarkov install file monitor. Publishes metadata-only change reports to GitHub."""
import base64, hashlib, json, os, time, urllib.error, urllib.request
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
SKIP_DIRS = {"logs", "crashdumps", "screenshots", "cache", "temp", ".git"}
SKIP_SUFFIXES = {".log", ".tmp", ".dmp"}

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
            if not path.is_file() or any(part.lower() in SKIP_DIRS for part in path.relative_to(GAME_DIR).parts[:-1]) or path.suffix.lower() in SKIP_SUFFIXES:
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

def load_state():
    try: return json.loads(STATE.read_text(encoding="utf-8"))
    except (OSError, ValueError): return None

def save_state(index):
    STATE.parent.mkdir(parents=True, exist_ok=True)
    STATE.write_text(json.dumps(index, separators=(",", ":")), encoding="utf-8")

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
    history = events + feed.get("changes", [])
    feed = {"updated_at": int(time.time()), "source": "Windows Tarkov installation monitor", "metadata_only": True, "changes": history[:MAX_EVENTS]}
    content = base64.b64encode(json.dumps(feed, ensure_ascii=False, separators=(",", ":")).encode()).decode()
    payload = {"message": "Update local Tarkov game-file change report", "content": content, "branch": BRANCH}
    if sha: payload["sha"] = sha
    request(f"{API}/repos/{REPO}/contents/{REMOTE_PATH}", "PUT", payload)

def scan():
    current = file_index()
    previous = load_state()
    if previous is None:
        save_state(current)
        print(f"Baseline created for {len(current)} files. No initial changes published.")
        return
    events = []
    now = int(time.time())
    for name, meta in current.items():
        old = previous.get(name)
        if old is None:
            events.append({"time": now, "kind": "ADDED", "name": name, "summary": "New file detected in the Tarkov installation.", "size": meta["size"]})
        elif old.get("size") != meta["size"] or old.get("mtime_ns") != meta["mtime_ns"]:
            path = GAME_DIR.joinpath(*name.split("/"))
            try: digest = sha256_file(path)
            except OSError: continue
            if old.get("sha256") != digest:
                events.append({"time": now, "kind": "MODIFIED", "name": name, "summary": "Game file contents changed.", "before_size": old.get("size"), "after_size": meta["size"], "sha256": digest})
            meta["sha256"] = digest
        elif old.get("sha256"):
            meta["sha256"] = old["sha256"]
    for name, old in previous.items():
        if name not in current:
            events.append({"time": now, "kind": "REMOVED", "name": name, "summary": "File no longer exists in the Tarkov installation.", "before_size": old.get("size")})
    save_state(current)
    if events:
        publish(events)
        print(f"Published {len(events)} file change(s).")
    else:
        print("No file changes detected.")

def main():
    if not TOKEN:
        raise SystemExit("Set TARKOVINFO_TOKEN in your environment; never put the token in this script.")
    if not GAME_DIR.is_dir():
        raise SystemExit("Set TARKOV_GAME_DIR to your actual EscapeFromTarkov installation folder.")
    print(f"Watching Tarkov folder: {GAME_DIR}")
    while True:
        try: scan()
        except Exception as exc: print(f"Monitor error: {exc}")
        time.sleep(POLL_SECONDS)

if __name__ == "__main__": main()
