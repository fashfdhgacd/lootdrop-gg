// Smoke + unit tests. Run the worker first (npm run dev) or set BASE_URL to the deployed URL.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = process.env.BASE_URL || "http://127.0.0.1:8797";

async function loadModule(entry) {
  const dir = mkdtempSync(join(tmpdir(), "ld-"));
  const out = join(dir, "mod.mjs");
  await build({ entryPoints: [entry], bundle: true, format: "esm", outfile: out, logLevel: "silent" });
  return import(out);
}

test("routes return 200", async () => {
  for (const p of ["/", "/free-games", "/android", "/free-games/steam", "/free-games/epic", "/free-games/pc", "/free-games/console", "/deals", "/recommendations", "/games/rpg", "/games/shooter", "/games/anime", "/news", "/codes", "/codes/genshin-impact", "/codes/blox-fruits", "/codes/brawl-stars", "/daily", "/daily/emoji", "/daily/reaction", "/daily/trivia", "/rss.xml", "/sitemap.xml", "/robots.txt", "/7f4a9c2e8b1d4f6a9e3c5b7d2a8f1e4c.txt", "/assets/app.css", "/assets/app.js", "/api/free-games"]) {
    const r = await fetch(BASE + p);
    assert.equal(r.status, 200, p);
  }
  assert.equal((await fetch(BASE + "/does-not-exist")).status, 404);
  assert.equal((await fetch(BASE + "/codes/not-a-game")).status, 404);
});

test("home shows real free games with posters and FREE price", async () => {
  const html = await (await fetch(BASE + "/")).text();
  const cards = html.match(/class="card"/g) || [];
  assert.ok(cards.length >= 1, "expected free game cards");
  assert.match(html, /class="free">FREE/);
  assert.match(html, /Claim Free/);
  assert.match(html, /<img src="https:\/\//);
  const api = await (await fetch(BASE + "/api/free-games")).json();
  assert.ok(api.games.length >= 1);
  for (const g of api.games) {
    assert.ok(g.title && !/giveaway/i.test(g.title), "clean title: " + g.title);
    assert.ok(/^https:\/\//.test(g.url), "claim url");
  }
});

test("codes pages have copy buttons, labels, how-to and JSON-LD", async () => {
  const idx = await (await fetch(BASE + "/codes")).text();
  const slugs = [...idx.matchAll(/href="\/codes\/([a-z0-9-]+)"/g)].map((m) => m[1]);
  assert.ok(new Set(slugs).size >= 10, "10 games in hub");
  for (const s of new Set(slugs)) {
    const html = await (await fetch(BASE + "/codes/" + s)).text();
    assert.match(html, /data-copy="/, s);
    assert.match(html, /How to Redeem/, s);
    assert.match(html, /Last checked/, s);
    assert.match(html, /application\/ld\+json/, s);
    assert.match(html, /Community-listed/, s);
    assert.doesNotMatch(html, />Verified</, s);
  }
});

test("sitemap and robots", async () => {
  const sm = await (await fetch(BASE + "/sitemap.xml")).text();
  assert.match(sm, /<urlset/);
  assert.match(sm, /\/codes\/genshin-impact/);
  const rb = await (await fetch(BASE + "/robots.txt")).text();
  assert.match(rb, /Sitemap: .*\/sitemap\.xml/);
});

test("normalizers + fallback", async () => {
  const fg = await loadModule("src/free-games.ts");
  assert.equal(fg.cleanTitle("Best Plumber (IndieGala) Giveaway"), "Best Plumber");
  assert.equal(fg.cleanTitle("Dwarven Realms (Steam) Key Giveaway"), "Dwarven Realms");
  const gp = fg.normalizeGamerPower([
    { id: 1, title: "Cool Game (Steam) Giveaway", worth: "$9.99", image: "https://img/x.jpg", platforms: "PC, Steam", end_date: "2026-12-31 23:59:00", status: "Active", type: "Game", open_giveaway_url: "https://x" },
    { id: 2, title: "Old (Steam) Giveaway", status: "Expired", type: "Game" },
  ]);
  assert.equal(gp.length, 1);
  assert.equal(gp[0].store, "Steam");
  assert.equal(gp[0].endDate, "2026-12-31T23:59:00.000Z");
  const epic = fg.normalizeEpic({ data: { Catalog: { searchStore: { elements: [
    { id: "a", title: "Epic Freebie", productSlug: "epic-freebie", keyImages: [{ type: "OfferImageWide", url: "https://e/img.jpg" }], price: { totalPrice: { originalPrice: 1999, currencyCode: "USD" } },
      promotions: { promotionalOffers: [{ promotionalOffers: [{ startDate: "2026-12-20T16:00:00.000Z", endDate: "2026-12-27T16:00:00.000Z", discountSetting: { discountPercentage: 0 } }] }], upcomingPromotionalOffers: [] } },
    { id: "b", title: "Mystery Game 10", productSlug: "[]", urlSlug: "mystery-10", promotions: { promotionalOffers: [], upcomingPromotionalOffers: [{ promotionalOffers: [{ startDate: "2026-12-27T16:00:00.000Z", endDate: "2026-12-28T16:00:00.000Z", discountSetting: { discountPercentage: 0 } }] }] } },
  ] } } } }, Date.parse("2026-12-25T00:00:00Z"));
  assert.equal(epic.current.length, 1);
  assert.equal(epic.current[0].worth, "$19.99");
  assert.equal(epic.upcoming.length, 1);
  assert.equal(epic.upcoming[0].title, "Mystery Game");
  assert.equal(epic.upcoming[0].url, "https://store.epicgames.com/en-US/p/mystery-10");
  const merged = fg.mergeGames(gp, epic.current);
  assert.equal(merged.length, 2);

  // Live fetch with both sources failing -> snapshot fallback, never throws.
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("offline"); };
  try {
    const res = await fg.fetchLiveFreeGames();
    assert.equal(res.fallback, true);
    assert.ok(res.games.length > 0);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("daily banks are big enough and well formed", async () => {
  const e = await loadModule("src/data/emoji.ts");
  const t = await loadModule("src/data/trivia.ts");
  assert.ok(e.EMOJI_PUZZLES.length >= 60);
  assert.equal(new Set(e.EMOJI_PUZZLES.map((p) => p.answer)).size, e.EMOJI_PUZZLES.length);
  assert.ok(t.TRIVIA.length >= 60);
  for (const q of t.TRIVIA) { assert.equal(q.options.length, 4); assert.ok(q.answer >= 0 && q.answer < 4); }
});

test("/pemilik is 200, noindex, no-store and shows the login form when signed out", async () => {
  const r = await fetch(BASE + "/pemilik");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("x-robots-tag") || "", /noindex/);
  assert.match(r.headers.get("cache-control") || "", /no-store/);
  const html = await r.text();
  assert.match(html, /Masuk panel/);
  assert.doesNotMatch(html, /monetag|popunder/i);
});

test("/api/pemilik/stats rejects unauthenticated requests", async () => {
  const r = await fetch(BASE + "/api/pemilik/stats");
  assert.equal(r.status, 401);
  assert.match(r.headers.get("cache-control") || "", /no-store/);
  const bad = await fetch(BASE + "/pemilik/login", { method: "POST", body: new URLSearchParams({ password: "definitely-wrong-" + Date.now() }), redirect: "manual" });
  assert.equal(bad.status, 401);
  assert.equal(bad.headers.get("set-cookie"), null);
});

test("/api/track accepts a valid beacon and rejects junk", async () => {
  const ua = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";
  const ok = await fetch(BASE + "/api/track", { method: "POST", headers: { "User-Agent": ua, "Content-Type": "text/plain", Origin: BASE }, body: JSON.stringify({ t: "pv", p: "/", r: "" }) });
  assert.equal(ok.status, 204);
  const junk = await fetch(BASE + "/api/track", { method: "POST", headers: { "User-Agent": ua, Origin: BASE }, body: "not json" });
  assert.equal(junk.status, 400);
  const js = await (await fetch(BASE + "/assets/app.js")).text();
  assert.match(js, /\/api\/track/);
});


test("new automated hubs: /android, /deals, /recommendations, /games/rpg, /news, /rss.xml, IndexNow", async () => {
  const andHtml = await (await fetch(BASE + "/android")).text();
  assert.match(andHtml, /Free Android/);
  assert.match(andHtml, /application\/ld\+json/);

  const dealsHtml = await (await fetch(BASE + "/deals")).text();
  assert.match(dealsHtml, /Big PC &amp; Steam Deals/);
  assert.match(dealsHtml, /Get Deal/);

  const recHtml = await (await fetch(BASE + "/recommendations")).text();
  assert.match(recHtml, /Free-to-Play Game Recommendations/);
  assert.match(recHtml, /\/games\/rpg/);

  const rpgHtml = await (await fetch(BASE + "/games/rpg")).text();
  assert.match(rpgHtml, /Best Free RPG Games/);
  assert.match(rpgHtml, /Play Free/);

  const newsHtml = await (await fetch(BASE + "/news")).text();
  assert.match(newsHtml, /Latest Gaming News/);

  const rss = await (await fetch(BASE + "/rss.xml")).text();
  assert.match(rss, /<rss version="2.0"/);
  assert.match(rss, /<item>/);

  const keyRes = await fetch(BASE + "/7f4a9c2e8b1d4f6a9e3c5b7d2a8f1e4c.txt");
  assert.equal(keyRes.status, 200);
  assert.equal((await keyRes.text()).trim(), "7f4a9c2e8b1d4f6a9e3c5b7d2a8f1e4c");

  const sm = await (await fetch(BASE + "/sitemap.xml")).text();
  assert.match(sm, /\/android/);
  assert.match(sm, /\/deals/);
  assert.match(sm, /\/recommendations/);
  assert.match(sm, /\/games\/rpg/);
  assert.doesNotMatch(sm, /<loc>[^<]*\/news<\/loc>/);
  assert.match(newsHtml, /<meta name="robots" content="noindex, follow">/);
});

test("phase 2 automated SEO hubs: /drops, /videos, /trending-free, /steam-sale-countdown, epic-next, epic-archive, /deal/:slug, /games/browser", async () => {
  const [dropsHtml, videosHtml, trendHtml, saleHtml, epicNextHtml, epicArchHtml, browserHtml, lowSpecHtml, sm] = await Promise.all([
    fetch(BASE + "/drops").then((r) => { assert.equal(r.status, 200); return r.text(); }),
    fetch(BASE + "/videos").then((r) => { assert.equal(r.status, 200); return r.text(); }),
    fetch(BASE + "/trending-free").then((r) => { assert.equal(r.status, 200); return r.text(); }),
    fetch(BASE + "/steam-sale-countdown").then((r) => { assert.equal(r.status, 200); return r.text(); }),
    fetch(BASE + "/free-games/epic-next").then((r) => { assert.equal(r.status, 200); return r.text(); }),
    fetch(BASE + "/free-games/epic-archive").then((r) => { assert.equal(r.status, 200); return r.text(); }),
    fetch(BASE + "/games/browser").then((r) => { assert.equal(r.status, 200); return r.text(); }),
    fetch(BASE + "/games/low-spec-pc").then((r) => { assert.equal(r.status, 200); return r.text(); }),
    fetch(BASE + "/sitemap.xml").then((r) => { assert.equal(r.status, 200); return r.text(); }),
  ]);

  assert.match(dropsHtml, /Free In-Game Loot/);
  assert.match(dropsHtml, /monetag/);
  assert.match(videosHtml, /Official Gaming Trailers/);
  assert.match(videosHtml, /data-yt-play=/);
  assert.doesNotMatch(videosHtml, /<iframe/i); // zero heavy iframes on initial load
  assert.match(trendHtml, /Most Played Free Steam Games/);
  assert.match(saleHtml, /Next Steam Sale Countdown/);
  assert.match(saleHtml, /data-countdown-iso=/);
  assert.match(epicNextHtml, /Next Epic Games Free Game/);
  assert.match(epicNextHtml, /data-countdown-iso="next-epic-thursday"/);
  assert.match(epicArchHtml, /All Epic Games Free Games Archive/);
  assert.match(browserHtml, /Free Browser Games/);
  assert.match(lowSpecHtml, /Low-Spec PC Games/);

  // Sitemap has new hubs + curated /deal/:slug pages and excludes /news
  assert.match(sm, /\/drops<\/loc>/);
  assert.match(sm, /\/videos<\/loc>/);
  assert.match(sm, /\/trending-free<\/loc>/);
  assert.match(sm, /\/steam-sale-countdown<\/loc>/);
  assert.match(sm, /\/free-games\/epic-next<\/loc>/);
  assert.match(sm, /\/free-games\/epic-archive<\/loc>/);
  assert.match(sm, /\/games\/browser<\/loc>/);
  assert.match(sm, /\/games\/low-spec-pc<\/loc>/);
  const dealMatch = sm.match(/<loc>https:\/\/lootdrop\.web\.id(\/deal\/[^<]+)<\/loc>/);
  assert.ok(dealMatch, "sitemap must include curated /deal/:slug URLs");

  const dealRes = await fetch(BASE + dealMatch[1]);
  assert.equal(dealRes.status, 200);
  const dealHtml = await dealRes.text();
  assert.match(dealHtml, /Price Comparison/);
  assert.match(dealHtml, /"@type":"Product"/);
  assert.match(dealHtml, /"@type":"Offer"/);
});
