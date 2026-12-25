# LootDrop

Free games, redeem codes and daily gamer challenges. Runs on a single Cloudflare Worker (free plan).

- **Free Games** (`/`, `/free-games`): live from the GamerPower and Epic Games Store APIs, cached at the edge and refreshed by a cron every 2 hours. If both sources fail, the last cached list (then a saved snapshot) is shown.
- **Redeem Codes** (`/codes`, `/codes/<slug>`): 10 games. Codes are seeded in `src/data/codes.ts` from public community trackers and labelled "Community-listed". Update `LAST_CHECKED` when refreshing.
- **Daily Games** (`/daily`): Emoji Game Guesser (97 puzzles), Pro Reaction Speed Test, Daily Gaming Trivia (76 questions). Daily rotation at 00:00 UTC, streaks in localStorage, shareable result cards.

## Develop

```bash
npm install
npm run dev          # http://127.0.0.1:8787
npm test             # route + data tests (BASE_URL=... to test the deployed site)
node --test test/browser.test.mjs   # Playwright browser tests
```

## Monetag

Ads are off. See `src/config/ads.ts` for where to paste Monetag Vignette / In-Page Push script hosts and zone IDs, then set `enabled: true` and redeploy.

## Deploy

```bash
npx wrangler deploy --config wrangler.jsonc
```
