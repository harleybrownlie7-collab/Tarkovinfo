# TARKOV INTEL

An unofficial Escape from Tarkov community database and map reference.

## Website features

- **Interactive maps:** locations are displayed inside the site, with zoom and pan.
- **PvE / PvP selector:** switches between the PvE and regular PvP game-data feeds.
- **Bosses:** boss-by-map spawn chances and spawn zone labels.
- **Extracts:** faction-specific extraction points and available switch / item requirements.
- **Keys:** searchable marked keys and mapped lock locations. The item catalogue is loaded only when the key section is opened.
- **Quests:** searchable quest list with trader, map, level and objective details.
- **Loot:** per-map summary of loot-container and loose-loot marker data.
- **Responsive design:** black and military-green theme for desktop and mobile.

## Live data

The site reads public JSON data from the [Tarkov.dev API](https://tarkov.dev/api). It requests the selected game mode independently:

- PvE: `https://json.tarkov.dev/pve/maps`, `/pve/tasks`, `/pve/traders`, and, when needed, `/pve/items`.
- PvP: `https://json.tarkov.dev/regular/maps`, `/regular/tasks`, `/regular/traders`, and, when needed, `/regular/items`.

Boss chances, extracts, locks, loot markers and quest objectives are displayed from the API data rather than manually copied percentages. Data may change as the game is patched. Use the refresh button to request the latest available feed.

## Map artwork and credits

Interactive map artwork is loaded from `assets.tarkov.dev`, which is maintained by the Tarkov.dev community project and its contributors. Artwork remains the property of its respective creators. Map layers are displayed in this website; the site does not send visitors to external map pages.

## Deploy with GitHub Pages

1. Open repository **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Select branch **main** and folder **/(root)**.
4. Save. GitHub Pages will publish the static site.

Expected URL: https://harleybrownlie7-collab.github.io/Tarkovinfo/

## Disclaimer

TARKOV INTEL is an unofficial fan-made reference and is not affiliated with Battlestate Games. Verify raid conditions and patch-sensitive information in-game.
