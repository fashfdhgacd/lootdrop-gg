import { getFreeGames, type PlatformHub } from "./free-games";
import {
  INDEXNOW_KEY,
  getGenreDef,
  getCachedFreeGames,
  getCachedDeals,
  getCachedRecommendations,
  getCachedCodes,
  getCachedNews,
  getCachedEpicArchive,
  getCachedTrendingSteam,
  getCachedTwitchDrops,
  getCachedLootDrops,
  getCachedVideos,
  refreshAllContent,
} from "./content-store";
import { ADS_TXT } from "./config/ads";
import { CSS } from "./styles";
import { CLIENT_JS } from "./client";
import {
  freeGamesPage, codesIndex, codesGamePage, dailyIndex, emojiPage, reactionPage, triviaPage,
  notFound, sitemap, robots, FAVICON, SITE_ORIGIN,
} from "./pages";
import {
  homePage, platformHubPage, dealsPage, recommendationsPage, genrePage, newsPage, rssFeed,
} from "./pages-extra";
import {
  dealDetailPage, epicNextPage, epicArchivePage, trendingFreePage, steamSaleCountdownPage, dropsPage, videosPage,
} from "./pages-phase2";
import { handleTrack, pruneOldEvents, type StatsEnv } from "./stats";
import { handlePemilik } from "./pemilik";
import { aboutPage, privacyPage } from "./pages-info";

export interface Env extends StatsEnv {}

interface Ctx { waitUntil(p: Promise<unknown>): void }

const HTML = "text/html; charset=utf-8";

function html(body: string, status = 200, cache = "public, max-age=300"): Response {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": HTML,
      "Cache-Control": cache,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    },
  });
}

function asset(body: string, type: string): Response {
  return new Response(body, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=3600" } });
}

const MONETAG_SW = `self.options = {
    "domain": "5gvci.com",
    "zoneId": 12566144
}
self.lary = ""
importScripts('https://5gvci.com/act/files/service-worker.min.js?r=sw')
`;

const FREE_HUBS = new Set<PlatformHub>(["steam", "epic", "pc", "console"]);

export async function handle(request: Request, env: Env = {}, ctx?: Ctx): Promise<Response> {
  const url = new URL(request.url);
  if (url.hostname === "www.lootdrop.web.id") {
    return Response.redirect(SITE_ORIGIN + url.pathname + url.search, 301);
  }
  const origin = SITE_ORIGIN;
  let path = url.pathname.replace(/\/+$/, "") || "/";

  if (path === "/api/track") return handleTrack(request, env, ctx);

  if (path === "/pemilik" || path.startsWith("/pemilik/") || path === "/api/pemilik/stats") {
    const res = await handlePemilik(request, env, path);
    if (res) return res;
    return new Response("Not Found", { status: 404, headers: { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "no-store" } });
  }

  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method Not Allowed", { status: 405 });

  if (path === "/assets/app.css") return asset(CSS, "text/css; charset=utf-8");
  if (path === "/assets/app.js") return asset(CLIENT_JS, "text/javascript; charset=utf-8");
  if (path === "/favicon.svg" || path === "/favicon.ico") return asset(FAVICON, "image/svg+xml");
  if (path === "/robots.txt") return asset(robots(origin), "text/plain; charset=utf-8");
  if (path === "/ads.txt") return asset(ADS_TXT, "text/plain; charset=utf-8");
  if (path === "/sw.js") return asset(MONETAG_SW, "application/javascript; charset=utf-8");
  if (path === `/${INDEXNOW_KEY}.txt`) return asset(INDEXNOW_KEY, "text/plain; charset=utf-8");
  if (path === "/sitemap.xml") {
    const [deals, recs] = await Promise.all([getCachedDeals(env), getCachedRecommendations(env)]);
    return new Response(sitemap(origin, { deals: deals.deals, recs: recs.games }), { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
  }
  if (path === "/rss.xml") {
    const [fg, deals, codes] = await Promise.all([getCachedFreeGames(env), getCachedDeals(env), getCachedCodes(env)]);
    return new Response(rssFeed(fg, deals, codes, origin), { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=1800" } });
  }

  if (path === "/api/free-games") {
    const data = url.searchParams.get("refresh") === "1" ? await getFreeGames({ force: true }) : await getCachedFreeGames(env);
    return new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=300" } });
  }

  if (path === "/") {
    const [fg, deals, recs, codes, news] = await Promise.all([
      getCachedFreeGames(env),
      getCachedDeals(env),
      getCachedRecommendations(env),
      getCachedCodes(env),
      getCachedNews(env),
    ]);
    return html(homePage(fg, deals, recs, codes, news, origin));
  }
  if (path === "/free-games") return html(freeGamesPage(await getCachedFreeGames(env), origin, path));
  if (path === "/android") {
    const [fg, codes, news] = await Promise.all([getCachedFreeGames(env), getCachedCodes(env), getCachedNews(env)]);
    return html(platformHubPage("android", fg, origin, { codes, news }));
  }
  if (path === "/free-games/epic-next") {
    const [fg, archive] = await Promise.all([getCachedFreeGames(env), getCachedEpicArchive(env)]);
    return html(epicNextPage(fg, archive, origin));
  }
  if (path === "/free-games/epic-archive") {
    const [archive, fg] = await Promise.all([getCachedEpicArchive(env), getCachedFreeGames(env)]);
    return html(epicArchivePage(archive, fg, origin), 200, "public, max-age=900");
  }
  if (path.startsWith("/free-games/")) {
    const hub = path.slice("/free-games/".length) as PlatformHub;
    if (FREE_HUBS.has(hub)) {
      const [fg, deals] = await Promise.all([getCachedFreeGames(env), hub === "steam" || hub === "pc" ? getCachedDeals(env) : Promise.resolve(undefined)]);
      return html(platformHubPage(hub, fg, origin, { deals }));
    }
  }
  if (path === "/deals") return html(dealsPage(await getCachedDeals(env), origin));
  if (path.startsWith("/deal/")) {
    const slug = path.slice("/deal/".length);
    const deals = await getCachedDeals(env);
    const deal = deals.deals.find((d) => d.slug === slug);
    if (deal) return html(dealDetailPage(deal, deals.deals, origin), 200, "public, max-age=900");
  }
  if (path === "/trending-free") {
    const [trending, deals] = await Promise.all([getCachedTrendingSteam(env), getCachedDeals(env)]);
    return html(trendingFreePage(trending, deals, origin));
  }
  if (path === "/steam-sale-countdown") {
    return html(steamSaleCountdownPage(await getCachedDeals(env), origin), 200, "public, max-age=900");
  }
  if (path === "/drops") {
    const [loot, twitch] = await Promise.all([getCachedLootDrops(env), getCachedTwitchDrops(env)]);
    return html(dropsPage(loot, origin, twitch));
  }
  if (path === "/videos") return html(videosPage(await getCachedVideos(env), origin));
  if (path === "/recommendations") return html(recommendationsPage(await getCachedRecommendations(env), origin), 200, "public, max-age=1800");
  if (path.startsWith("/games/")) {
    const genre = getGenreDef(path.slice("/games/".length));
    if (genre) return html(genrePage(genre, await getCachedRecommendations(env), origin), 200, "public, max-age=1800");
  }
  if (path === "/news") return html(newsPage(await getCachedNews(env), origin));
  if (path === "/codes") {
    const codes = await getCachedCodes(env);
    return html(codesIndex(origin, codes.games, codes.fetchedAt), 200, "public, max-age=1800");
  }
  if (path.startsWith("/codes/")) {
    const slug = path.slice("/codes/".length);
    const codes = await getCachedCodes(env);
    const game = codes.games.find((g) => g.slug === slug);
    if (game) return html(codesGamePage(game, origin, codes.games, codes.fetchedAt), 200, "public, max-age=1800");
  }
  if (path === "/about") return html(aboutPage(origin), 200, "public, max-age=3600");
  if (path === "/privacy") return html(privacyPage(origin), 200, "public, max-age=3600");
  if (path === "/daily") return html(dailyIndex(origin), 200, "public, max-age=1800");
  if (path === "/daily/emoji") return html(emojiPage(origin), 200, "public, max-age=1800");
  if (path === "/daily/reaction") return html(reactionPage(origin), 200, "public, max-age=1800");
  if (path === "/daily/trivia") return html(triviaPage(origin), 200, "public, max-age=1800");

  return html(notFound(origin), 404, "no-store");
}

export default {
  fetch: (request: Request, env: Env, ctx: Ctx) => handle(request, env, ctx),
  // Cron (every 2 hours): refresh all 5 automated feeds in D1 content_cache, ping IndexNow on changes, prune old analytics.
  async scheduled(_event: unknown, env: Env, ctx: Ctx) {
    ctx.waitUntil(refreshAllContent(env).catch(() => {}));
    ctx.waitUntil(pruneOldEvents(env).catch(() => {}));
  },
};
