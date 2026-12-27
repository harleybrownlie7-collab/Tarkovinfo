# TarkovInfo Windows game-file monitor

This optional Windows companion watches the local Escape from Tarkov installation in read-only mode and publishes file-change reports, including line-by-line diffs for supported text files, to the TarkovInfo Game Changes feed.

## What it sends
Added, modified and removed file paths, change type, timestamp, file sizes, and SHA-256. For JSON, TXT, INI, XML, YAML, YML and CFG files up to 256 KB, it also publishes a capped unified diff showing the actual added and removed lines. Binary and unsupported files are still published as metadata-only events, rather than being silently discarded. It never modifies the game, reads process memory, or interacts with BattlEye.

## Requirements
- Windows 10/11
- Python 3.10 or newer
- A GitHub fine-grained personal access token restricted to `harleybrownlie7-collab/Tarkovinfo`, with **Contents: Read and write** only.
- The Tarkov installation folder on this PC.

## Configure
Open PowerShell and set these environment variables for the current session (replace the example values locally; do not send the token to anyone):

```powershell
$env:TARKOV_GAME_DIR = "C:\path\to\EscapeFromTarkov"
$env:TARKOVINFO_TOKEN = "github_pat_YOUR_TOKEN"
$env:TARKOVINFO_REPO = "harleybrownlie7-collab/Tarkovinfo"
python .\tarkovinfo_windows_monitor.py
```

The first run creates a local baseline and does not publish the existing files as changes. Leave the window running to monitor continuously. The baseline is stored under %LOCALAPPDATA%\TarkovInfoMonitor.

## Important
Keep the token private. Revoke it in GitHub settings if it is exposed. Do not enable broad account permissions. This monitor reports file-level changes only; it does not decrypt or reverse engineer game assets.


## Actual file differences

After updating the monitor, restart it. It will seed local text snapshots into the existing baseline without reporting the initial scan as changes. From then on, when a supported text file changes, the report includes the actual before/after line diff. Open the change from the Game Changes page to view the coloured diff. The first modification of a file that has no previous text snapshot may show metadata only; subsequent modifications will include the diff. The monitor does not upload full files, only the changed lines, with output capped to keep reports small.


## Updating the monitor

When a new monitor version is committed to GitHub, stop the currently running Windows monitor (Ctrl+C), download the updated `tools/tarkovinfo_windows_monitor.py`, replace the old local copy, and start it again using the same environment variables. The running Python process does not automatically download script updates. The monitor now publishes added, modified and removed files even when no text diff is available, and it only advances its baseline after GitHub confirms publication so failed uploads are retried.
