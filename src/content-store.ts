// Automated content store backed by Cloudflare D1 `content_cache`.
// STRICT $0 EXTRA COST: D1 writes happen ONLY in the 2-hour scheduled cron (~6 writes/run).
// Page requests read from a short in-memory isolate cache -> D1 content_cache -> live fallback (no D1 write on GET).
import { fetchLiveFreeGames, getFreeGames, type FreeGamesResult } from "./free-games";
import { GAMES, LAST_CHECKED, type GameCodes, type CodeEntry } from "./data/codes";
import type { StatsEnv } from "./stats";

export const INDEXNOW_KEY = "7f4a9c2e8b1d4f6a9e3c5b7d2a8f1e4c";
export const SITE_HOST = "lootdrop.web.id";
export const SITE_URL = "https://lootdrop.web.id";

// ---------- Types ----------
export interface DealItem {
  id: string;
  title: string;
  salePrice: string;
  normalPrice: string;
  savingsPct: number;
  storeName: string;
  storeId: string;
  dealUrl: string;
  thumb: string;
  thumbFallback?: string; // CheapShark thumbnail, used if the Steam header image fails
  metacriticScore: number;
  steamRatingText: string;
  steamRatingPercent: number;
  dealRating: string;
}

export interface DealsResult {
  deals: DealItem[];
  fetchedAt: string;
  fallback: boolean;
}

export interface RecommendedGame {
  id: number;
  title: string;
  thumbnail: string;
  description: string;
  url: string;
  genre: string;
  platform: string;
  publisher: string;
  developer: string;
  releaseDate: string;
}

export interface RecommendationsResult {
  games: RecommendedGame[];
  fetchedAt: string;
  fallback: boolean;
}

export interface LiveCodesResult {
  games: GameCodes[];
  fetchedAt: string;
  liveUpdatedSlugs: string[];
  fallback: boolean;
}

export interface NewsItem {
  id: string;
  title: string;
  link: string;
  source: string;
  pubDate: string;
  excerpt: string;
  image: string;
}

export interface NewsResult {
  items: NewsItem[];
  fetchedAt: string;
  sources: string[];
  fallback: boolean;
}

export interface IndexNowMeta {
  lastPingAt: string | null;
  lastPingCount: number;
  lastPingStatus: number | null;
  knownIds: string[];
}

export interface GenreDef {
  slug: string;
  name: string;
  description: string;
  match: (g: RecommendedGame) => boolean;
}

export const GENRES: GenreDef[] = [
  { slug: "shooter", name: "Shooter", description: "Top free-to-play FPS, tactical, and hero shooters on PC and browser.", match: (g) => /shooter/i.test(g.genre) },
  { slug: "mmorpg", name: "MMORPG", description: "Best free-to-play massively multiplayer online RPGs with open worlds and raids.", match: (g) => /mmorpg|mmo|mmoarpg/i.test(g.genre) },
  { slug: "rpg", name: "RPG", description: "Free action RPGs, dungeon crawlers, and fantasy adventures worth playing.", match: (g) => /rpg|dungeon|fantasy/i.test(g.genre) },
  { slug: "strategy", name: "Strategy", description: "Free strategy, RTS, tower defense, and tactical war games.", match: (g) => /strategy/i.test(g.genre) },
  { slug: "moba", name: "MOBA", description: "Competitive free-to-play arena battlers and team MOBAs.", match: (g) => /moba/i.test(g.genre) },
  { slug: "battle-royale", name: "Battle Royale", description: "Free battle royale survival shooters and last-player-standing arenas.", match: (g) => /battle royale/i.test(g.genre) },
  { slug: "anime", name: "Anime", description: "Free-to-play anime-styled RPGs, gacha adventures, and cel-shaded action games.", match: (g) => /anime|genshin|honkai|wuthering|tower of fantasy|naruto|dragon ball|bleach|gacha|cel-shaded|manga|waifu/i.test(g.title + " " + g.description + " " + g.genre) },
  { slug: "racing", name: "Racing", description: "Free arcade racers, street drifting, and motorsport games.", match: (g) => /racing/i.test(g.genre) },
  { slug: "sports", name: "Sports", description: "Free-to-play football, basketball, and competitive sports games.", match: (g) => /sports/i.test(g.genre) },
  { slug: "card-game", name: "Card Game", description: "Free digital CCGs, deckbuilders, and tactical card battlers.", match: (g) => /card/i.test(g.genre) },
];

export function getGenreDef(slug: string): GenreDef | undefined {
  return GENRES.find((g) => g.slug === slug);
}

// ---------- In-memory isolate cache (5 min TTL) ----------
const MEM_TTL_MS = 5 * 60 * 1000;
const memCache = new Map<string, { value: unknown; expiresAt: number }>();

function memGet<T>(key: string): T | null {
  const hit = memCache.get(key);
  if (!hit || Date.now() > hit.expiresAt) return null;
  return hit.value as T;
}

function memSet<T>(key: string, value: T): void {
  memCache.set(key, { value, expiresAt: Date.now() + MEM_TTL_MS });
}

// ---------- D1 content_cache helpers ----------
async function readD1Cache<T>(env: StatsEnv, key: string): Promise<T | null> {
  if (!env.DB) return null;
  try {
    const row = await env.DB.prepare("SELECT payload FROM content_cache WHERE key = ?").bind(key).first<{ payload: string }>();
    if (!row?.payload) return null;
    return JSON.parse(row.payload) as T;
  } catch {
    return null;
  }
}

async function writeD1Cache(env: StatsEnv, key: string, payload: unknown): Promise<boolean> {
  if (!env.DB) return false;
  try {
    const now = Math.floor(Date.now() / 1000);
    await env.DB.prepare(
      "INSERT INTO content_cache (key, payload, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at"
    ).bind(key, JSON.stringify(payload), now).run();
    memSet(key, payload);
    return true;
  } catch {
    return false;
  }
}

async function fetchJson(url: string, timeoutMs = 8000): Promise<any> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "LootDropBot/1.0 (+https://lootdrop.web.id)", Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`${url} -> ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

async function fetchText(url: string, timeoutMs = 8000): Promise<string> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "LootDropBot/1.0 (+https://lootdrop.web.id)", Accept: "application/rss+xml, application/xml, text/xml" },
    });
    if (!res.ok) throw new Error(`${url} -> ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(t);
  }
}

// ---------- 1. Free Games (via D1 cache) ----------
export async function getCachedFreeGames(env: StatsEnv): Promise<FreeGamesResult> {
  const hit = memGet<FreeGamesResult>("free_games");
  if (hit) return hit;
  const d1 = await readD1Cache<FreeGamesResult>(env, "free_games");
  if (d1 && Array.isArray(d1.games) && d1.games.length > 0) {
    memSet("free_games", d1);
    return d1;
  }
  const live = await getFreeGames();
  memSet("free_games", live);
  return live;
}

// ---------- 2. Big PC & Steam Deals (CheapShark) ----------
const CHEAPSHARK_DEALS_URL = "https://www.cheapshark.com/api/1.0/deals?onSale=1&lowerPrice=0&upperPrice=20&pageSize=36&sortBy=Deal%20Rating";
const CHEAPSHARK_STORES_URL = "https://www.cheapshark.com/api/1.0/stores";

const DEFAULT_STORES: Record<string, string> = {
  "1": "Steam", "2": "GamersGate", "3": "GreenManGaming", "7": "GOG", "8": "EA App",
  "11": "Humble Store", "13": "Ubisoft", "15": "Fanatical", "21": "WinGameStore",
  "23": "GameBillet", "24": "Voidu", "25": "Epic Games", "27": "Gamesplanet",
  "28": "Gamesload", "29": "2Game", "30": "IndieGala", "31": "Blizzard", "33": "DLGamer", "34": "Noctre", "35": "DreamGame",
};

export async function fetchLiveDeals(): Promise<DealsResult> {
  const [dealsRes, storesRes] = await Promise.allSettled([
    fetchJson(CHEAPSHARK_DEALS_URL),
    fetchJson(CHEAPSHARK_STORES_URL),
  ]);
  const storeMap: Record<string, string> = { ...DEFAULT_STORES };
  if (storesRes.status === "fulfilled" && Array.isArray(storesRes.value)) {
    for (const s of storesRes.value) {
      if (s?.storeID && s?.storeName) storeMap[String(s.storeID)] = String(s.storeName);
    }
  }
  if (dealsRes.status !== "fulfilled" || !Array.isArray(dealsRes.value)) {
    return { deals: [], fetchedAt: new Date().toISOString(), fallback: true };
  }
  const deals: DealItem[] = dealsRes.value
    .filter((d: any) => d && d.title && d.dealID)
    .map((d: any) => {
      const storeId = String(d.storeID ?? "1");
      const steamAppId = d.steamAppID ? String(d.steamAppID) : "";
      const thumb = steamAppId
        ? `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${steamAppId}/header.jpg`
        : String(d.thumb ?? "");
      return {
        id: `cs-${d.dealID}`,
        title: String(d.title),
        salePrice: `$${Number(d.salePrice || 0).toFixed(2)}`,
        normalPrice: `$${Number(d.normalPrice || 0).toFixed(2)}`,
        savingsPct: Math.round(Number(d.savings || 0)),
        storeName: storeMap[storeId] || "PC Store",
        storeId,
        dealUrl: `https://www.cheapshark.com/redirect?dealID=${d.dealID}`,
        thumb,
        thumbFallback: String(d.thumb ?? ""),
        metacriticScore: Number(d.metacriticScore || 0),
        steamRatingText: String(d.steamRatingText || ""),
        steamRatingPercent: Number(d.steamRatingPercent || 0),
        dealRating: String(d.dealRating || "0"),
      };
    });
  return { deals, fetchedAt: new Date().toISOString(), fallback: deals.length === 0 };
}

export async function getCachedDeals(env: StatsEnv): Promise<DealsResult> {
  const hit = memGet<DealsResult>("deals");
  if (hit) return hit;
  const d1 = await readD1Cache<DealsResult>(env, "deals");
  if (d1 && Array.isArray(d1.deals) && d1.deals.length > 0) {
    memSet("deals", d1);
    return d1;
  }
  const live = await fetchLiveDeals().catch(() => ({ deals: [], fetchedAt: new Date().toISOString(), fallback: true }));
  memSet("deals", live);
  return live;
}

// ---------- 3. Automated Game Recommendations (FreeToGame) ----------
const FREETOGAME_URL = "https://www.freetogame.com/api/games";

export async function fetchLiveRecommendations(): Promise<RecommendationsResult> {
  try {
    const raw = await fetchJson(FREETOGAME_URL);
    if (!Array.isArray(raw)) throw new Error("not array");
    const games: RecommendedGame[] = raw
      .filter((g: any) => g && g.id && g.title && g.game_url)
      .map((g: any) => ({
        id: Number(g.id),
        title: String(g.title).trim(),
        thumbnail: String(g.thumbnail || ""),
        description: String(g.short_description || "").trim(),
        url: String(g.game_url),
        genre: String(g.genre || "Action").trim(),
        platform: String(g.platform || "PC (Windows)").trim(),
        publisher: String(g.publisher || "").trim(),
        developer: String(g.developer || "").trim(),
        releaseDate: String(g.release_date || "").trim(),
      }));
    return { games, fetchedAt: new Date().toISOString(), fallback: games.length === 0 };
  } catch {
    return { games: [], fetchedAt: new Date().toISOString(), fallback: true };
  }
}

export async function getCachedRecommendations(env: StatsEnv): Promise<RecommendationsResult> {
  const hit = memGet<RecommendationsResult>("recommendations");
  if (hit) return hit;
  const d1 = await readD1Cache<RecommendationsResult>(env, "recommendations");
  if (d1 && Array.isArray(d1.games) && d1.games.length > 0) {
    memSet("recommendations", d1);
    return d1;
  }
  const live = await fetchLiveRecommendations();
  memSet("recommendations", live);
  return live;
}

// ---------- 4. Automated Live Redeem Codes (HoYoverse APIs + fallback) ----------
interface HoyoEndpoint {
  slug: string;
  ennead: string;
  seria: string;
}

const HOYO_ENDPOINTS: HoyoEndpoint[] = [
  { slug: "genshin-impact", ennead: "https://api.ennead.cc/mihoyo/genshin/codes", seria: "https://hoyo-codes.seria.moe/codes?game=genshin" },
  { slug: "honkai-star-rail", ennead: "https://api.ennead.cc/mihoyo/starrail/codes", seria: "https://hoyo-codes.seria.moe/codes?game=hkrpg" },
  { slug: "zenless-zone-zero", ennead: "https://api.ennead.cc/mihoyo/zenless/codes", seria: "https://hoyo-codes.seria.moe/codes?game=nap" },
];

function cleanReward(raw: unknown): string {
  if (Array.isArray(raw)) return raw.map((x) => String(x).trim()).filter(Boolean).join(", ");
  const s = String(raw ?? "").replace(/;/g, ", ").replace(/\*/g, " ×").trim();
  return s || "In-game rewards";
}

export async function fetchLiveCodes(): Promise<LiveCodesResult> {
  const fetchedAt = new Date().toISOString();
  const liveMap = new Map<string, { active: CodeEntry[]; expired: CodeEntry[] }>();
  const liveUpdatedSlugs: string[] = [];

  await Promise.all(
    HOYO_ENDPOINTS.map(async (ep) => {
      const [enRes, serRes] = await Promise.allSettled([fetchJson(ep.ennead, 7000), fetchJson(ep.seria, 7000)]);
      const activeByCode = new Map<string, CodeEntry>();
      const expiredByCode = new Map<string, CodeEntry>();

      if (serRes.status === "fulfilled" && Array.isArray(serRes.value?.codes)) {
        for (const item of serRes.value.codes) {
          const code = String(item?.code || "").trim();
          if (!code) continue;
          const key = code.toUpperCase();
          const reward = cleanReward(item?.rewards);
          if (String(item?.status || "OK").toUpperCase() === "OK") {
            activeByCode.set(key, { code, reward, status: "community", isNew: true });
          } else {
            expiredByCode.set(key, { code, reward, status: "community" });
          }
        }
      }

      if (enRes.status === "fulfilled" && enRes.value) {
        if (Array.isArray(enRes.value.active)) {
          for (const item of enRes.value.active) {
            const code = String(item?.code || "").trim();
            if (!code) continue;
            const key = code.toUpperCase();
            const reward = cleanReward(item?.rewards);
            const prev = activeByCode.get(key);
            activeByCode.set(key, {
              code,
              reward: prev && prev.reward !== "In-game rewards" ? prev.reward : reward,
              status: "community",
              isNew: prev?.isNew ?? false,
            });
          }
        }
        if (Array.isArray(enRes.value.inactive)) {
          for (const item of enRes.value.inactive.slice(0, 12)) {
            const code = String(item?.code || "").trim();
            if (!code) continue;
            const key = code.toUpperCase();
            if (!activeByCode.has(key)) {
              expiredByCode.set(key, { code, reward: cleanReward(item?.rewards), status: "community" });
            }
          }
        }
      }

      if (activeByCode.size > 0) {
        liveUpdatedSlugs.push(ep.slug);
        liveMap.set(ep.slug, {
          active: Array.from(activeByCode.values()),
          expired: Array.from(expiredByCode.values()).slice(0, 10),
        });
      }
    })
  );

  const games: GameCodes[] = GAMES.map((base) => {
    const live = liveMap.get(base.slug);
    if (!live) return base;
    const seen = new Set(live.active.map((x) => x.code.toUpperCase()));
    const expiredSet = new Set(live.expired.map((x) => x.code.toUpperCase()));
    // Keep any evergreen static active codes that aren't explicitly marked expired.
    const extraStatic = base.active.filter((x) => !seen.has(x.code.toUpperCase()) && !expiredSet.has(x.code.toUpperCase()));
    const mergedActive = [...live.active, ...extraStatic];
    const mergedExpired = live.expired.length > 0 ? live.expired : base.expired;
    return {
      ...base,
      active: mergedActive,
      expired: mergedExpired,
      sourceNote: `Auto-synced every 2 hours from live community HoYoverse trackers + verified fallback list.`,
    };
  });

  return {
    games,
    fetchedAt,
    liveUpdatedSlugs,
    fallback: liveUpdatedSlugs.length === 0,
  };
}

export async function getCachedCodes(env: StatsEnv): Promise<LiveCodesResult> {
  const hit = memGet<LiveCodesResult>("live_codes");
  if (hit) return hit;
  const d1 = await readD1Cache<LiveCodesResult>(env, "live_codes");
  if (d1 && Array.isArray(d1.games) && d1.games.length > 0) {
    memSet("live_codes", d1);
    return d1;
  }
  const fallback: LiveCodesResult = {
    games: GAMES,
    fetchedAt: LAST_CHECKED,
    liveUpdatedSlugs: [],
    fallback: true,
  };
  memSet("live_codes", fallback);
  return fallback;
}

// ---------- 5. Automated Gaming News & Updates (RSS) ----------
const RSS_FEEDS: { name: string; url: string }[] = [
  { name: "PC Gamer", url: "https://www.pcgamer.com/rss/" },
  { name: "Eurogamer", url: "https://www.eurogamer.net/feed" },
  { name: "PocketGamer", url: "https://www.pocketgamer.com/rss/" },
];

function decodeXml(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&nbsp;/g, " ");
}

function stripTags(s: string): string {
  return decodeXml(s).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function extractTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  const m = block.match(re);
  return m ? m[1].trim() : "";
}

function extractImage(block: string): string {
  const m1 = block.match(/<(?:media:content|media:thumbnail|enclosure)[^>]+url=["']([^"']+)["']/i);
  if (m1 && /^https?:\/\//i.test(m1[1])) return m1[1];
  const m2 = block.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (m2 && /^https?:\/\//i.test(m2[1])) return m2[1];
  return "";
}

export function parseRssItems(xml: string, source: string, limit = 15): NewsItem[] {
  const items: NewsItem[] = [];
  const matches = xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi);
  for (const m of matches) {
    if (items.length >= limit) break;
    const block = m[1];
    const title = stripTags(extractTag(block, "title"));
    const link = decodeXml(extractTag(block, "link")).trim();
    if (!title || !/^https?:\/\//i.test(link)) continue;
    const pubRaw = stripTags(extractTag(block, "pubDate"));
    const parsed = Date.parse(pubRaw);
    const pubDate = Number.isNaN(parsed) ? new Date().toISOString() : new Date(parsed).toISOString();
    const rawDesc = stripTags(extractTag(block, "description"));
    const excerpt = rawDesc.length > 180 ? rawDesc.slice(0, 177).replace(/\s+\S*$/, "") + "…" : rawDesc;
    const image = extractImage(block);
    items.push({
      id: `news-${source.toLowerCase().replace(/[^a-z0-9]/g, "")}-${link.slice(-32)}`,
      title,
      link,
      source,
      pubDate,
      excerpt,
      image,
    });
  }
  return items;
}

export async function fetchLiveNews(): Promise<NewsResult> {
  const results = await Promise.allSettled(
    RSS_FEEDS.map(async (f) => ({ name: f.name, items: parseRssItems(await fetchText(f.url, 8000), f.name, 14) }))
  );
  const all: NewsItem[] = [];
  const sources: string[] = [];
  const seenLinks = new Set<string>();
  for (const r of results) {
    if (r.status === "fulfilled" && r.value.items.length > 0) {
      sources.push(r.value.name);
      for (const item of r.value.items) {
        if (seenLinks.has(item.link)) continue;
        seenLinks.add(item.link);
        all.push(item);
      }
    }
  }
  all.sort((a, b) => Date.parse(b.pubDate) - Date.parse(a.pubDate));
  return {
    items: all.slice(0, 30),
    fetchedAt: new Date().toISOString(),
    sources,
    fallback: all.length === 0,
  };
}

export async function getCachedNews(env: StatsEnv): Promise<NewsResult> {
  const hit = memGet<NewsResult>("news");
  if (hit) return hit;
  const d1 = await readD1Cache<NewsResult>(env, "news");
  if (d1 && Array.isArray(d1.items) && d1.items.length > 0) {
    memSet("news", d1);
    return d1;
  }
  const live = await fetchLiveNews().catch(() => ({ items: [], fetchedAt: new Date().toISOString(), sources: [], fallback: true }));
  memSet("news", live);
  return live;
}

// ---------- 6. IndexNow Auto-Ping ----------
export async function getIndexNowMeta(env: StatsEnv): Promise<IndexNowMeta> {
  const d1 = await readD1Cache<IndexNowMeta>(env, "indexnow_meta");
  return d1 ?? { lastPingAt: null, lastPingCount: 0, lastPingStatus: null, knownIds: [] };
}

export async function pingIndexNow(urls: string[]): Promise<number | null> {
  if (!urls.length) return null;
  try {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host: SITE_HOST,
        key: INDEXNOW_KEY,
        keyLocation: `${SITE_URL}/${INDEXNOW_KEY}.txt`,
        urlList: Array.from(new Set(urls)).slice(0, 100),
      }),
    });
    return res.status;
  } catch {
    return null;
  }
}

// ---------- Master 2-Hour Cron Refresh ----------
export async function refreshAllContent(env: StatsEnv): Promise<{
  freeGames: number;
  deals: number;
  recommendations: number;
  liveCodeSlugs: number;
  news: number;
  indexNowPinged: number;
  indexNowStatus: number | null;
}> {
  const [fg, deals, recs, codes, news, prevMeta] = await Promise.all([
    fetchLiveFreeGames(),
    fetchLiveDeals(),
    fetchLiveRecommendations(),
    fetchLiveCodes(),
    fetchLiveNews(),
    getIndexNowMeta(env),
  ]);

  const writes: Promise<boolean>[] = [];
  if (!fg.fallback) writes.push(writeD1Cache(env, "free_games", fg));
  if (!deals.fallback) writes.push(writeD1Cache(env, "deals", deals));
  if (!recs.fallback) writes.push(writeD1Cache(env, "recommendations", recs));
  if (codes.games.length > 0) writes.push(writeD1Cache(env, "live_codes", codes));
  if (!news.fallback) writes.push(writeD1Cache(env, "news", news));
  await Promise.all(writes);

  // Detect newly added IDs and ping IndexNow only when content actually changed.
  const prevSet = new Set(prevMeta.knownIds);
  const currentIds: string[] = [
    ...fg.games.map((g) => g.id),
    ...deals.deals.slice(0, 20).map((d) => d.id),
    ...codes.games.flatMap((g) => g.active.map((c) => `code:${g.slug}:${c.code}`)),
  ];
  const changedUrls = new Set<string>();
  const newFree = fg.games.filter((g) => !prevSet.has(g.id));
  if (newFree.length > 0) {
    changedUrls.add(`${SITE_URL}/`);
    changedUrls.add(`${SITE_URL}/free-games`);
    if (newFree.some((g) => /android|ios|mobile/i.test([g.store, ...g.platforms].join(" ")))) changedUrls.add(`${SITE_URL}/android`);
    if (newFree.some((g) => /steam/i.test([g.store, ...g.platforms].join(" ")))) changedUrls.add(`${SITE_URL}/free-games/steam`);
    if (newFree.some((g) => /epic/i.test([g.store, ...g.platforms].join(" ")))) changedUrls.add(`${SITE_URL}/free-games/epic`);
  }
  const newDeals = deals.deals.slice(0, 20).filter((d) => !prevSet.has(d.id));
  if (newDeals.length > 0) {
    changedUrls.add(`${SITE_URL}/`);
    changedUrls.add(`${SITE_URL}/deals`);
  }
  for (const g of codes.games) {
    if (g.active.some((c) => !prevSet.has(`code:${g.slug}:${c.code}`))) {
      changedUrls.add(`${SITE_URL}/codes`);
      changedUrls.add(`${SITE_URL}/codes/${g.slug}`);
    }
  }
  if (prevMeta.knownIds.length === 0) {
    // First-ever seed: submit core hubs once.
    for (const p of ["/", "/free-games", "/android", "/deals", "/codes", "/recommendations", "/news", "/daily"]) {
      changedUrls.add(`${SITE_URL}${p}`);
    }
  }

  let pingStatus: number | null = prevMeta.lastPingStatus;
  let pingAt = prevMeta.lastPingAt;
  let pingCount = prevMeta.lastPingCount;
  const urlsToPing = Array.from(changedUrls);
  if (urlsToPing.length > 0) {
    pingStatus = await pingIndexNow(urlsToPing);
    pingAt = new Date().toISOString();
    pingCount = urlsToPing.length;
  }

  await writeD1Cache(env, "indexnow_meta", {
    lastPingAt: pingAt,
    lastPingCount: pingCount,
    lastPingStatus: pingStatus,
    knownIds: currentIds.slice(0, 600),
  } satisfies IndexNowMeta);

  return {
    freeGames: fg.games.length,
    deals: deals.deals.length,
    recommendations: recs.games.length,
    liveCodeSlugs: codes.liveUpdatedSlugs.length,
    news: news.items.length,
    indexNowPinged: urlsToPing.length,
    indexNowStatus: pingStatus,
  };
}
