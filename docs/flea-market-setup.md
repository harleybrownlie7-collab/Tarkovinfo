# Flea Market shared history setup

The Flea Market now has a server-side history API backed by the existing Cloudflare D1 binding used by the story game.

## 1. Apply the database migration

In Cloudflare Dashboard:

1. Open **Workers & Pages → D1** and select the database already bound to the TarkovInfo Pages project as **GAME_DB**.
2. Open its **Console**.
3. Run the complete SQL from `migrations/0002_flea_market_history.sql`.

Do not create a new database unless the Pages project is also updated so its `GAME_DB` binding points to that database.

## 2. Configure the collector secret

Create one strong random token (at least 32 random bytes). For example, generate one locally with:

```powershell
[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

Use the exact same value in both places:

- **Cloudflare Pages → TarkovInfo → Settings → Variables and Secrets**: add `FLEA_CRON_TOKEN` as an encrypted secret and redeploy.
- **GitHub → Tarkovinfo → Settings → Secrets and variables → Actions**: add repository secret `FLEA_CRON_TOKEN`.

The GitHub Actions collector calls `POST /api/flea/collect` every five minutes. The endpoint rejects requests without the matching bearer token.

## 3. Verify it

After the migration and secrets are in place:

- Open `https://tarkovinfo.pages.dev/api/flea/status`. It should return the latest collection time and snapshot count.
- Run **Collect Tarkov flea market prices** once from the GitHub Actions tab using **Run workflow**.
- Open an item on the Flea Market page. Its chart will use shared database readings when available.

The collector stores a snapshot when an item's price changes, plus a six-hour heartbeat when it does not. It retains 30 days and collects PvE, regular PvP and PvP Season independently. The workflow runs every five minutes; GitHub's scheduled workflow timing is approximate, not a guaranteed exact clock.
