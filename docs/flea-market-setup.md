# Flea Market data setup

The Flea Market uses the public Tarkov.dev JSON API for both live item data and per-item historical flea prices. The Flea Market runtime does not require Cloudflare D1.

## Data sources

- Live item list and current flea values: `https://json.tarkov.dev/{gameMode}/items`
- English item translations: `https://json.tarkov.dev/{gameMode}/items_en`
- Historical flea prices: `https://json.tarkov.dev/{gameMode}/prices/{itemId}`
- Supported modes: `regular`, `pve`, and `pvp-season`

The history endpoint is proxied by `/api/flea/history` so the site can apply edge caching and keep a consistent response shape for the chart.

## Caching and resilience

- The Pages Function caches upstream history responses at the edge for five minutes, with stale-while-revalidate caching where supported.
- History is requested only when a visitor opens an item's detail panel, not for every item in the market list.
- If Tarkov.dev has no history for an item, the page shows the browser's locally collected readings when available.
- If Tarkov.dev is temporarily unavailable, the page keeps any local browser history and displays a clear message.
- Current market items refresh in the browser every five minutes.

Tarkov.dev is an external community API, so this design removes the Flea Market's D1 dependency but cannot guarantee that the upstream provider will never have an outage.

## Cloudflare D1

The Flea Market no longer reads from or writes to D1. The scheduled GitHub Actions collector has been retired. Existing D1 tables and historical rows are intentionally left untouched as a backup until the Tarkov.dev-backed charts have been verified in production.

Do not delete the old flea-market D1 tables or unbind a database used by any other part of the site until production testing is complete.

## Verification

1. Open the Flea Market page and confirm current items and prices load.
2. Switch between PvE, PvP and PvP Season.
3. Open a frequently traded item and confirm the chart shows Tarkov.dev historical readings.
4. Test an item with no history and confirm the page shows a helpful empty state.
5. Open `/api/flea/status`; it should report `databaseRequired: false`.
6. Open `/api/flea/history?mode=pve&itemId=<24-character-item-id>` for a known item and confirm it returns `ok: true` and a history array.
