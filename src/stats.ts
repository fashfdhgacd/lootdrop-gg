// Owner analytics for LootDrop, stored in Cloudflare D1 (binding DB).
// Cost: one D1 row INSERT per tracked event. No KV writes, no Durable Objects.
import { filterFreeGamesByHub } from "./free-games";
import { getCachedFreeGames, getCachedDeals, getCachedRecommendations, getCachedCodes, getCachedNews, getCachedEpicArchive, getCachedTrendingSteam, getCachedLootDrops, getCachedVideos, getIndexNowMeta, isCuratedDeal } from "./content-store";
import { GAMES, LAST_CHECKED } from "./data/codes";

export interface StatsEnv {
  DB?: D1Database;
  PEMILIK_PASSWORD?: string;
}

export type EventType = "pv" | "code_copy" | "deal_click" | "daily_play";
const TYPES = new Set<string>(["pv", "code_copy", "deal_click", "daily_play"]);
const RAW_RETENTION_DAYS = 30;
const WIB_OFFSET = 7 * 3600;

export function dayWib(ms: number = Date.now()): string {
  return new Date(ms + WIB_OFFSET * 1000).toISOString().slice(0, 10);
}

export function shiftDay(day: string, delta: number): string {
  return new Date(Date.parse(day + "T00:00:00Z") + delta * 86400000).toISOString().slice(0, 10);
}

const BOT_RE = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|embedly|quora link|preview|wget|curl|python|httpclient|scrapy|headless|phantom|lighthouse|pagespeed|pingdom|uptime|monitor|ahrefs|semrush|mj12|dotbot|petalbot|bytespider|gptbot|claudebot|amazonbot|applebot|feedfetcher|validator|go-http|okhttp|java\/|libwww|axios|node-fetch|undici|postman|insomnia/i;

export function isBot(ua: string | null): boolean {
  if (!ua || ua.length < 12) return true;
  return BOT_RE.test(ua);
}

export function isTrackablePath(path: string): boolean {
  const p = path.toLowerCase();
  if (p === "/pemilik" || p.startsWith("/pemilik/")) return false;
  if (p.startsWith("/api/")) return false;
  if (p.startsWith("/assets/")) return false;
  if (p === "/robots.txt" || p === "/sitemap.xml" || p === "/ads.txt" || p.startsWith("/favicon")) return false;
  return true;
}

export function deviceOf(ua: string): "mobile" | "desktop" {
  return /mobile|android|iphone|ipad|ipod|opera mini|iemobile/i.test(ua) ? "mobile" : "desktop";
}

const SOURCE_RULES: [RegExp, string][] = [
  [/(^|\.)google\./, "Google"],
  [/(^|\.)bing\.com$/, "Bing"],
  [/(^|\.)yandex\./, "Yandex"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo"],
  [/(^|\.)reddit\.com$|(^|\.)redd\.it$/, "Reddit"],
  [/(^|\.)(twitter|x)\.com$|(^|\.)t\.co$/, "X / Twitter"],
  [/(^|\.)discord\.com$|(^|\.)discordapp\.com$|(^|\.)discord\.gg$/, "Discord"],
  [/(^|\.)telegram\.org$|(^|\.)t\.me$/, "Telegram"],
  [/(^|\.)facebook\.com$|(^|\.)fb\.com$|(^|\.)fb\.me$/, "Facebook"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)tiktok\.com$/, "TikTok"],
  [/(^|\.)youtube\.com$|(^|\.)youtu\.be$/, "YouTube"],
  [/(^|\.)yahoo\./, "Yahoo"],
  [/(^|\.)brave\.com$/, "Brave Search"],
  [/(^|\.)ecosia\.org$/, "Ecosia"],
];

export function sourceOf(referrer: string, selfHost: string): string {
  if (!referrer) return "Direct";
  let host = "";
  try { host = new URL(referrer).hostname.toLowerCase(); } catch { return "Direct"; }
  if (!host) return "Direct";
  const self = selfHost.toLowerCase().replace(/^www\./, "");
  if (host.replace(/^www\./, "") === self) return "Internal";
  for (const [re, name] of SOURCE_RULES) if (re.test(host)) return name;
  return "Other";
}

export function cleanPath(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.startsWith("/")) return null;
  let p = raw.split(/[?#]/)[0].replace(/\/{2,}/g, "/");
  if (p.length > 1) p = p.replace(/\/+$/, "");
  if (p.length > 200 || /[\s<>"']/.test(p)) return null;
  return p || "/";
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Anonymized visitor id: hash of WIB day + IP + UA + a server secret; rotates daily, IP is never stored. */
export async function sessionHash(env: StatsEnv, day: string, ip: string, ua: string): Promise<string> {
  return (await sha256Hex(`${day}|${ip}|${ua}|${env.PEMILIK_PASSWORD || "lootdrop"}`)).slice(0, 16);
}

/** POST /api/track — tiny beacon. Always answers fast; the D1 write runs in waitUntil. */
export async function handleTrack(request: Request, env: StatsEnv, ctx?: { waitUntil(p: Promise<unknown>): void }): Promise<Response> {
  const done = (status = 204) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  if (request.method !== "POST") return done(405);
  const ua = request.headers.get("user-agent");
  if (isBot(ua)) return done();
  // Only accept beacons from our own pages.
  const origin = request.headers.get("origin");
  const self = new URL(request.url).hostname;
  if (origin) {
    try { if (new URL(origin).hostname !== self) return done(403); } catch { return done(403); }
  }
  let body: any = null;
  try {
    const text = await request.text();
    if (text.length > 2000) return done(413);
    body = JSON.parse(text);
  } catch { return done(400); }
  const type = String(body?.t || "");
  const path = cleanPath(body?.p);
  if (!TYPES.has(type) || !path) return done(400);
  if (!isTrackablePath(path)) return done();
  if (!env.DB) return done();

  const now = Date.now();
  const day = dayWib(now);
  const ip = request.headers.get("cf-connecting-ip") || "";
  const country = String((request as any).cf?.country || request.headers.get("cf-ipcountry") || "XX").slice(0, 2).toUpperCase();
  const ref = typeof body?.r === "string" ? body.r.slice(0, 500) : "";
  const source = type === "pv" ? sourceOf(ref, self) : "Internal";
  const device = deviceOf(ua || "");

  const write = (async () => {
    const sid = await sessionHash(env, day, ip, ua || "");
    await env.DB!.prepare(
      "INSERT INTO events (ts, day_wib, session_hash, type, path, source, country, device) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    ).bind(Math.floor(now / 1000), day, sid, type, path, source, country, device).run();
  })().catch(() => {});
  if (ctx) ctx.waitUntil(write); else await write;
  return done();
}

/** Cron maintenance: fold raw rows older than 30 days into tiny rollups, then delete them. */
export async function pruneOldEvents(env: StatsEnv, now = Date.now()): Promise<void> {
  if (!env.DB) return;
  const cutoffDay = shiftDay(dayWib(now), -RAW_RETENTION_DAYS);
  const db = env.DB;
  const old = await db.prepare("SELECT COUNT(*) AS n FROM events WHERE day_wib < ?").bind(cutoffDay).first<{ n: number }>();
  if (!old || !old.n) return;
  await db.batch([
    db.prepare(`INSERT INTO daily_summary (day_wib, type, events, uniques)
      SELECT day_wib, type, COUNT(*), COUNT(DISTINCT session_hash) FROM events WHERE day_wib < ? GROUP BY day_wib, type
      ON CONFLICT(day_wib, type) DO UPDATE SET events = excluded.events, uniques = excluded.uniques`).bind(cutoffDay),
    db.prepare(`INSERT INTO daily_breakdown (day_wib, dim, key, views)
      SELECT day_wib, 'source', source, COUNT(*) FROM events WHERE day_wib < ? AND type = 'pv' GROUP BY day_wib, source
      ON CONFLICT(day_wib, dim, key) DO UPDATE SET views = excluded.views`).bind(cutoffDay),
    db.prepare(`INSERT INTO daily_breakdown (day_wib, dim, key, views)
      SELECT day_wib, 'path', path, COUNT(*) FROM events WHERE day_wib < ? AND type = 'pv' GROUP BY day_wib, path
      ON CONFLICT(day_wib, dim, key) DO UPDATE SET views = excluded.views`).bind(cutoffDay),
    db.prepare(`INSERT INTO daily_breakdown (day_wib, dim, key, views)
      SELECT day_wib, 'country', country, COUNT(*) FROM events WHERE day_wib < ? AND type = 'pv' GROUP BY day_wib, country
      ON CONFLICT(day_wib, dim, key) DO UPDATE SET views = excluded.views`).bind(cutoffDay),
    db.prepare(`INSERT INTO daily_breakdown (day_wib, dim, key, views)
      SELECT day_wib, 'device', device, COUNT(*) FROM events WHERE day_wib < ? AND type = 'pv' GROUP BY day_wib, device
      ON CONFLICT(day_wib, dim, key) DO UPDATE SET views = excluded.views`).bind(cutoffDay),
    db.prepare("DELETE FROM events WHERE day_wib < ?").bind(cutoffDay),
  ]);
}

type Row = Record<string, any>;

async function all(db: D1Database, sql: string, ...binds: unknown[]): Promise<Row[]> {
  const r = await db.prepare(sql).bind(...binds).all<Row>();
  return r.results || [];
}

export async function buildStats(env: StatsEnv, now = Date.now()): Promise<Row> {
  const today = dayWib(now);
  const from7 = shiftDay(today, -6);
  const from14 = shiftDay(today, -13);
  const nowSec = Math.floor(now / 1000);
  const db = env.DB;

  let online = 0, todayPv = 0, todayUniq = 0, weekPv = 0, weekUniq = 0, rows = 0;
  const interactions = { code_copy: 0, deal_click: 0, daily_play: 0 } as Record<string, number>;
  let chart: { day: string; views: number; uniques: number }[] = [];
  let sourcesToday: Row[] = [], sources7: Row[] = [], topPages: Row[] = [], countries: Row[] = [], devices: Row[] = [];
  let dbOk = !!db;

  if (db) {
    try {
      const [o, t, w, inter, days, st, s7, tp, co, dv, rc] = await db.batch<Row>([
        db.prepare("SELECT COUNT(DISTINCT session_hash) AS n FROM events WHERE ts >= ?").bind(nowSec - 300),
        db.prepare("SELECT COUNT(*) AS pv, COUNT(DISTINCT session_hash) AS u FROM events WHERE day_wib = ? AND type = 'pv'").bind(today),
        db.prepare("SELECT COUNT(*) AS pv, COUNT(DISTINCT session_hash || day_wib) AS u FROM events WHERE day_wib >= ? AND type = 'pv'").bind(from7),
        db.prepare("SELECT type, COUNT(*) AS n FROM events WHERE day_wib = ? AND type <> 'pv' GROUP BY type").bind(today),
        db.prepare("SELECT day_wib AS day, COUNT(*) AS views, COUNT(DISTINCT session_hash) AS uniques FROM events WHERE day_wib >= ? AND type = 'pv' GROUP BY day_wib ORDER BY day_wib").bind(from14),
        db.prepare("SELECT source, COUNT(*) AS views, COUNT(DISTINCT session_hash) AS uniques FROM events WHERE day_wib = ? AND type = 'pv' GROUP BY source ORDER BY views DESC").bind(today),
        db.prepare("SELECT source, COUNT(*) AS views, COUNT(DISTINCT session_hash || day_wib) AS uniques FROM events WHERE day_wib >= ? AND type = 'pv' GROUP BY source ORDER BY views DESC").bind(from7),
        db.prepare("SELECT path, COUNT(*) AS views, COUNT(DISTINCT session_hash || day_wib) AS uniques FROM events WHERE day_wib >= ? AND type = 'pv' GROUP BY path ORDER BY views DESC LIMIT 15").bind(from7),
        db.prepare("SELECT country, COUNT(*) AS views, COUNT(DISTINCT session_hash || day_wib) AS uniques FROM events WHERE day_wib >= ? AND type = 'pv' GROUP BY country ORDER BY views DESC LIMIT 10").bind(from7),
        db.prepare("SELECT device, COUNT(*) AS views FROM events WHERE day_wib >= ? AND type = 'pv' GROUP BY device ORDER BY views DESC").bind(from7),
        db.prepare("SELECT COUNT(*) AS n FROM events"),
      ]);
      online = Number(o.results?.[0]?.n || 0);
      todayPv = Number(t.results?.[0]?.pv || 0); todayUniq = Number(t.results?.[0]?.u || 0);
      weekPv = Number(w.results?.[0]?.pv || 0); weekUniq = Number(w.results?.[0]?.u || 0);
      for (const r of inter.results || []) interactions[String(r.type)] = Number(r.n || 0);
      const byDay = new Map((days.results || []).map((r) => [String(r.day), r]));
      for (let i = 0; i < 14; i++) {
        const d = shiftDay(from14, i);
        const r = byDay.get(d);
        chart.push({ day: d, views: Number(r?.views || 0), uniques: Number(r?.uniques || 0) });
      }
      sourcesToday = st.results || []; sources7 = s7.results || [];
      topPages = tp.results || []; countries = co.results || []; devices = dv.results || [];
      rows = Number(rc.results?.[0]?.n || 0);
    } catch {
      dbOk = false;
    }
  }
  if (!chart.length) for (let i = 0; i < 14; i++) chart.push({ day: shiftDay(from14, i), views: 0, uniques: 0 });

  const [fg, deals, recs, codes, news, epicArch, trending, drops, videos, idxMeta] = await Promise.all([
    getCachedFreeGames(env).catch(() => ({ games: [], upcoming: [], fetchedAt: "", sources: { gamerpower: false, epic: false }, fallback: true })),
    getCachedDeals(env).catch(() => ({ deals: [], fetchedAt: "", fallback: true })),
    getCachedRecommendations(env).catch(() => ({ games: [], fetchedAt: "", fallback: true })),
    getCachedCodes(env).catch(() => ({ games: GAMES, fetchedAt: LAST_CHECKED, liveUpdatedSlugs: [], fallback: true })),
    getCachedNews(env).catch(() => ({ items: [], fetchedAt: "", sources: [], fallback: true })),
    getCachedEpicArchive(env).catch(() => ({ items: [], fetchedAt: "" })),
    getCachedTrendingSteam(env).catch(() => ({ games: [], fetchedAt: "", fallback: true })),
    getCachedLootDrops(env).catch(() => ({ items: [], fetchedAt: "", fallback: true })),
    getCachedVideos(env).catch(() => ({ items: [], channels: [], fetchedAt: "", fallback: true })),
    getIndexNowMeta(env).catch(() => ({ lastPingAt: null, lastPingCount: 0, lastPingStatus: null, knownIds: [] })),
  ]);
  const freeGames = { count: fg.games.length, upcoming: fg.upcoming.length, fetchedAt: fg.fetchedAt, fallback: fg.fallback };
  const androidGames = filterFreeGamesByHub(fg.games, "android").length;
  const activeCodes = codes.games.reduce((n, g) => n + g.active.length, 0);

  return {
    ok: true,
    dbOk,
    generatedAt: new Date(now).toISOString(),
    today,
    online,
    todayStats: { views: todayPv, uniques: todayUniq },
    week: { views: weekPv, uniques: weekUniq },
    interactions,
    chart,
    sourcesToday,
    sources7,
    topPages,
    countries,
    devices,
    content: {
      freeGames: freeGames.count,
      upcoming: freeGames.upcoming,
      lastRefresh: freeGames.fetchedAt,
      fallback: freeGames.fallback,
      androidGames,
      deals: deals.deals.length,
      curatedDeals: deals.deals.filter(isCuratedDeal).length,
      recommendations: recs.games.length,
      news: news.items.length,
      epicArchive: epicArch.items.length,
      trendingSteam: trending.games.length,
      lootDrops: drops.items.length,
      videos: videos.items.length,
      codeGames: codes.games.length,
      activeCodes,
      codesChecked: codes.fetchedAt || LAST_CHECKED,
      lastIndexNowAt: idxMeta.lastPingAt,
      lastIndexNowCount: idxMeta.lastPingCount,
      lastIndexNowStatus: idxMeta.lastPingStatus,
      d1Rows: rows,
    },
  };
}
