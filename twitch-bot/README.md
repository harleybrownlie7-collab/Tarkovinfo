# ClownPrinceBot

A cheeky Twitch chat bot for the ClownPrince channel. It reads Tarkov item and flea-price data from the existing TarkovInfo Cloudflare Pages API.

## Included in this first build

- `!price <item>` — looks up the flea price by full name, short name or partial name.
- `!item <item>` — returns catalogue category, weight, base value and flea value.
- `!ammo <round>` — returns available calibre, damage, penetration and armour-damage fields.
- `!eft` / `!help` — displays commands.
- Cheeky, low-frequency automatic chat replies to greetings and common Tarkov conversation topics.
- PvE / regular PvP / PvP Season feed selection through `TARKOV_MODE`.
- In-memory item caching and per-user command cooldowns.
- No D1 dependency and no extra price database. The existing `/api/flea/items` route is used.

## Requirements

- Node.js 20 or newer.
- A Twitch account for the bot (recommended: create a separate account named ClownPrinceBot).
- A Twitch chat OAuth token for that bot account.
- The deployed TarkovInfo Pages site.

## Setup on Windows

1. Install Node.js 20 LTS or newer from https://nodejs.org/.
2. Open PowerShell in this `twitch-bot` folder.
3. Run `npm install`.
4. Copy `.env.example` to a new file named `.env`.
5. Fill in the Twitch bot username, OAuth token and your channel name.
6. Leave `TARKOVINFO_API_BASE=https://tarkovinfo.pages.dev` if that is your live site.
7. Run `npm start`.

Keep the terminal open while the bot is running. Press Ctrl+C to stop it.

## Twitch credentials

Generate a chat token for the separate bot account using a trusted Twitch OAuth flow. The token must allow the bot to read and send chat messages (chat:read and chat:write). Keep the token only in the local `.env` file. Never commit `.env`, paste the token into chat, or share it with anyone. If it is exposed, revoke it and generate a new one.

## Configuration

- `TARKOV_MODE=pve` (default); accepted values: `pve`, `regular`, `pvp-season`.
- `PRICE_CACHE_MS=120000` — keep the item feed in memory for two minutes.
- `COMMAND_COOLDOWN_MS=5000` — per-viewer command cooldown.
- `AUTO_CHAT_COOLDOWN_MS=90000` — minimum interval between automatic replies.
- `AUTO_CHAT_ENABLED=true` — set false to disable automatic banter while retaining commands.

## Notes

The bot reports prices present in the TarkovInfo item feed; it does not invent a price if the feed has none. The live API can be unavailable or upstream data may be delayed. The first version intentionally uses deterministic banter rather than an AI service, so it has no AI API bill.
