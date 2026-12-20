# TARKOV INTEL

Unofficial Escape from Tarkov community database, progression tracker and interactive map reference.

## Website features

- **Interactive in-page maps:** 13 locations with zoom, pan, vector/tile artwork, native floor layers, underground levels and map labels.
- **Clickable map intelligence:** boss, PMC/Scav spawn, extract, key lock, quest objective, loot, hazard, switch, transit, BTR, stationary weapon and landmark overlays.
- **Database-to-map navigation:** boss, extract, marked-key lock, quest and individual loot entries can jump to a map position and highlight it.
- **Game modes:** regular PvP, PvE and PvP Season, each using its own game-data endpoints.
- **Bosses:** mode-specific overall boss spawn chances, every listed spawn-location chance, and escort group-size chances, grouped into separate map-by-map sections. The full list expands with the page (no nested scroll limit), and mode changes clear boss filters so all maps are shown. The database count reports boss/map entries, location rates and escort rates.
- **Extracts:** faction-specific exits, positions, switches and supplied item requirements.
- **Keys:** searchable marked keys and mapped lock positions.
- **Quests:** searchable objectives, map filters, Kappa and Lightkeeper filters, a browser-saved completion checklist, and live overall/Kappa/Lightkeeper progress bars. PvE, regular PvP and PvP Season progress are stored separately.
- **Loot:** individual container and loose-loot locations with map navigation.
- **Items:** searchable item catalogue with category filters, item icons, base values and flea-price fields.
- **Ammunition:** searchable ammo list with calibre, penetration, damage, armour damage and fragmentation information.
- **Hideout upgrades:** station levels, required items, trader levels and station prerequisites.
- **Hideout crafts:** searchable recipes by station, materials, rewards and craft duration.
- **Trader barters:** searchable trader exchanges, loyalty level, required items and rewards.
- **Field Guides:** practical map, quest-routing, keys/loot and ammunition preparation guides linked to the database.\n- **Behind Enemy Lines story game:** a hardcore, choice-driven single-player campaign with branching story decisions, combat, loot, a persistent browser save, stash, trader reputation, quests and hideout upgrades.
- **Raid planner:** save a map, objective, keys/loadout, extraction plan and squad notes separately for PvE, regular PvP and PvP Season. Plan edits are saved in the browser; selected maps can be opened directly in the tactical viewer.
- **Pre-raid checklist:** ten deployment checks with browser-saved progress.
- **Responsive black and military-green theme.**

## Separate pages

The website navigation uses separate GitHub Pages routes rather than one long page:

- `index.html` — Tactical Maps
- `bosses.html` — Bosses and spawn chances
- `extracts.html` — Extraction points
- `keys.html` — Keys and mapped locks
- `quests.html` — Quest database and progression
- `loot.html` — Loot locations
- `items.html` — Item database
- `ammo.html` — Ammunition database
- `hideout.html` — Hideout upgrades
- `crafts.html` — Hideout crafts
- `barters.html` — Trader barters
- `guides.html` — Field guides and raid planner\n- `story-game.html` — Behind Enemy Lines single-player survival campaign

The header navigation is shared across every page. Database pages keep the selected game-mode controls, filters and saved browser progress. Links to map locations open the Maps page with the chosen location and coordinates.

## Live data

The site uses the public [Tarkov.dev JSON API](https://tarkov.dev/api). The published [endpoint catalogue](https://json.tarkov.dev/endpoints) lists the available endpoints and game modes, including `regular`, `pve` and `pvp-season`.

The boss database loads the selected mode's maps feed independently from tasks and traders, so a quest or trader feed outage does not hide valid boss spawn rates. Tasks and traders load separately and show their own warning if unavailable.

The website uses the selected game mode for the maps, tasks, traders, items, hideout, crafts and barters feeds. Where the response has translation keys, the site merges the matching English dictionary endpoint so names display as readable labels.

The item catalogue is downloaded only when a feature needs item names, such as keys, ammunition, the item browser, crafts or barters. This avoids downloading the large item dataset on the initial page load.

Data is community-maintained and may change after game patches. The refresh controls re-request the relevant feeds rather than simply redrawing cached results. API availability and freshness are outside this website's control.

## Map artwork and metadata

Map bounds, transforms, SVG/tile paths and floor metadata are stored in `map-config.json`, based on the community-maintained [Tarkov.dev map metadata](https://github.com/the-hideout/tarkov-dev/blob/main/src/data/maps.json). Map display, floor handling and coordinate rendering are implemented in `map-viewer.js`.

Map artwork is loaded from `assets.tarkov.dev`. Artwork and map metadata remain the property of their respective creators and contributors. This is an unofficial community reference.

## Deploy with GitHub Pages

1. Open repository **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Select branch **main** and folder **/(root)**.
4. Save. GitHub Pages will publish the static site.

Expected URL: https://harleybrownlie7-collab.github.io/Tarkovinfo/

## Free hosting with Cloudflare Pages

A Cloudflare Pages project can provide a free `*.pages.dev` address and deploy this static site automatically from GitHub.

To publish it at `https://tarkovinfo.pages.dev` (subject to the project name being available):

1. Sign in to [Cloudflare](https://dash.cloudflare.com/) or create a free account.
2. Open **Workers & Pages** and choose **Create application → Pages → Connect to Git**.
3. Connect GitHub and authorise access to this repository: `harleybrownlie7-collab/Tarkovinfo`.
4. Choose the `Tarkovinfo` repository and set the project name to `tarkovinfo`. Choose the name carefully: Cloudflare says a `pages.dev` subdomain cannot be changed after project creation.
5. Set production branch to `main`, build command to `exit 0`, and build output directory to `.` (the repository root, where `index.html` and the other page files live).
6. Save and deploy. Cloudflare will provide the final `pages.dev` URL and automatically deploy future pushes to `main`.

If `tarkovinfo` is unavailable, choose a name such as `tarkovinfo-eft` before creating the project. The GitHub Pages URL can remain available as a backup.

Cloudflare's Free plan includes Git-connected Pages deployments and currently lists up to 500 builds per month. No paid domain is needed for the `pages.dev` address.

## Disclaimer

TARKOV INTEL is an unofficial fan-made reference and is not affiliated with Battlestate Games. Verify raid conditions and patch-sensitive information in-game.
