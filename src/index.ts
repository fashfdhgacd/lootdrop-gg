import { getFreeGames } from "./free-games";
import { getGame } from "./data/codes";
import { ADS_TXT } from "./config/ads";
import { CSS } from "./styles";
import { CLIENT_JS } from "./client";
import {
  freeGamesPage, codesIndex, codesGamePage, dailyIndex, emojiPage, reactionPage, triviaPage,
  notFound, sitemap, robots, FAVICON, SITE_ORIGIN,
} from "./pages";
import { handleTrack, pruneOldEvents, type StatsEnv } from "./stats";
import { handlePemilik } from "./pemilik";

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

export async function handle(request: Request, env: Env = {}, ctx?: Ctx): Promise<Response> {
  const url = new URL(request.url);
  if (url.hostname === "www.lootdrop.web.id") {
    return Response.redirect(SITE_ORIGIN + url.pathname + url.search, 301);
  }
  // Canonical host for SEO tags, sitemap and robots, whichever host served the request.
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
  if (path === "/sitemap.xml") return new Response(sitemap(origin), { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });

  if (path === "/api/free-games") {
    const data = await getFreeGames({ force: url.searchParams.get("refresh") === "1" });
    return new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=300" } });
  }

  if (path === "/" || path === "/free-games") return html(freeGamesPage(await getFreeGames(), origin, path));
  if (path === "/codes") return html(codesIndex(origin), 200, "public, max-age=1800");
  if (path.startsWith("/codes/")) {
    const game = getGame(path.slice("/codes/".length));
    if (game) return html(codesGamePage(game, origin), 200, "public, max-age=1800");
  }
  if (path === "/daily") return html(dailyIndex(origin), 200, "public, max-age=1800");
  if (path === "/daily/emoji") return html(emojiPage(origin), 200, "public, max-age=1800");
  if (path === "/daily/reaction") return html(reactionPage(origin), 200, "public, max-age=1800");
  if (path === "/daily/trivia") return html(triviaPage(origin), 200, "public, max-age=1800");

  return html(notFound(origin), 404, "no-store");
}

export default {
  fetch: (request: Request, env: Env, ctx: Ctx) => handle(request, env, ctx),
  // Cron: refresh the free-games cache every 2 hours, then prune old analytics rows in D1.
  async scheduled(_event: unknown, env: Env, ctx: Ctx) {
    ctx.waitUntil(getFreeGames({ force: true }));
    ctx.waitUntil(pruneOldEvents(env).catch(() => {}));
  },
};
