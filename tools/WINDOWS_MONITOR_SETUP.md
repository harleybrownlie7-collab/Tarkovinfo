# TarkovInfo Windows game-file monitor

This optional Windows companion watches the local Escape from Tarkov installation in read-only mode and publishes metadata-only change reports to the TarkovInfo Game Changes feed.

## What it sends
Relative file path, change type, timestamp, file size, and SHA-256 for changed files. It never uploads game-file contents, modifies the game, reads process memory, or interacts with BattlEye. Some changes will not reveal their gameplay meaning.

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
