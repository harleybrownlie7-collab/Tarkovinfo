# TARKOV INTEL

Unofficial Escape from Tarkov community database and map reference.

## Website features

- **Interactive in-page maps:** 13 locations, zoom, pan, vector/tile artwork, layer selectors and map markers.
- **Database-to-map navigation:** boss, extract, marked-key lock, quest-objective and loot records include **View on Map** actions.
- **Map marker layers:** toggle boss spawns, PMC/Scav spawns, extracts, key locks, loot containers and quest objectives independently.
- **PvE / PvP selector:** switches between separate live game-data feeds.
- **Bosses:** boss-by-map spawn chances and spawn-zone markers.
- **Extracts:** faction-specific exits, positions and supplied switch/item requirements.
- **Keys:** searchable marked keys and mapped lock positions.
- **Quests:** searchable quest list with trader, map, level and objective details; task markers are shown where position data is available.
- **Loot:** map container and loose-loot markers.
- **Responsive dark military-green / black theme.**

## Data and map resources

The site reads public game data from the [Tarkov.dev JSON API](https://tarkov.dev/api). PvE and PvP are requested independently:

- PvE: `https://json.tarkov.dev/pve/maps`, `/pve/tasks`, `/pve/traders`, and, when needed, `/pve/items`.
- PvP: `https://json.tarkov.dev/regular/maps`, `/regular/tasks`, `/regular/traders`, and, when needed, `/regular/items`.

Current interactive map bounds, transforms, SVG/tile paths and level metadata are stored in `map-config.json`, based on the community-maintained [Tarkov.dev map metadata](https://github.com/the-hideout/tarkov-dev/blob/main/src/data/maps.json). Map viewing and coordinate rendering are implemented in `map-viewer.js`.

Map artwork is loaded from `assets.tarkov.dev`. Artwork and map metadata remain the property of their respective creators and contributors. This site is an unofficial community reference.

## Deploy with GitHub Pages

1. Open repository **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Select branch **main** and folder **/(root)**.
4. Save. GitHub Pages will publish the static site.

Expected URL: https://harleybrownlie7-collab.github.io/Tarkovinfo/

## Data freshness

Use **Refresh Database** after a game update or when you need to request the latest available game data. The API updates data when upstream changes are available. Spawn chances and raid conditions are patch-sensitive and should be checked in-game.

## Disclaimer

TARKOV INTEL is an unofficial fan-made reference and is not affiliated with Battlestate Games. Verify raid conditions and patch-sensitive information in-game.
