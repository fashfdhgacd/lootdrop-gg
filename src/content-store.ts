// Automated content store backed by Cloudflare D1 `content_cache`.
// STRICT $0 EXTRA COST: D1 writes happen ONLY in the 2-hour scheduled cron (~10 writes/run).
// Page requests read from a short in-memory isolate cache -> D1 content_cache -> live fallback (no D1 write on GET).
import { cleanTitle, fetchLiveFreeGames, getFreeGames, type FreeGame, type FreeGamesResult } from "./free-games";
import { GAMES, LAST_CHECKED, type GameCodes, type CodeEntry } from "./data/codes";
import type { StatsEnv } from "./stats";
import { parseWikiCodes } from "./wiki-codes";

export const INDEXNOW_KEY = "7f4a9c2e8b1d4f6a9e3c5b7d2a8f1e4c";
export const SITE_HOST = "lootdrop.web.id";
export const SITE_URL = "https://lootdrop.web.id";

// ---------- Types ----------
export interface DealStoreOffer {
  storeName: string;
  storeId: string;
  salePrice: string;
  normalPrice: string;
  savingsPct: number;
  dealUrl: string;
}

export interface DealItem {
  id: string;
  slug: string;
  gameId: string;
  steamAppId: string;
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
  steamRatingCount: number;
  dealRating: string;
  releaseDate: string | null;
  otherStores?: DealStoreOffer[];
}

export interface DealsResult {
  deals: DealItem[];
  fetchedAt: string;
  fallback: boolean;
  /** Which source produced the list. */
  source?: "cheapshark" | "steam";
  /** True when every source failed and the saved copy was too old to show. */
  stale?: boolean;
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

export interface EpicArchiveItem {
  slug: string;
  title: string;
  image: string;
  description: string;
  url: string;
  worth: string | null;
  firstSeen: string;
  endDate: string | null;
  status: "active" | "upcoming" | "ended";
}

export interface EpicArchiveResult {
  items: EpicArchiveItem[];
  fetchedAt: string;
}

export interface TrendingSteamGame {
  rank: number;
  lastWeekRank: number;
  appId: number;
  name: string;
  peakPlayers: number;
  isFree: boolean;
  thumb: string;
  thumbFallback: string;
  storeUrl: string;
}

export interface TrendingSteamResult {
  games: TrendingSteamGame[];
  fetchedAt: string;
  fallback: boolean;
}

export interface LootDropItem {
  id: string;
  title: string;
  worth: string | null;
  image: string;
  description: string;
  instructions: string;
  url: string;
  platforms: string[];
  kind: string;
  endDate: string | null;
  published: string | null;
  users: number;
}

export interface LootDropsResult {
  items: LootDropItem[];
  fetchedAt: string;
  fallback: boolean;
}

export interface VideoItem {
  id: string;
  videoId: string;
  title: string;
  channel: string;
  url: string;
  published: string;
  thumb: string;
  thumbFallback: string;
}

export interface VideosResult {
  items: VideoItem[];
  channels: string[];
  fetchedAt: string;
  fallback: boolean;
}

export interface IndexNowMeta {
  lastPingAt: string | null;
  lastPingCount: number;
  lastPingStatus: number | null;
  knownIds: string[];
  pendingUrls?: string[];
  backoffUntil?: string | null;
  consecutiveFailures?: number;
}

export interface GenreDef {
  slug: string;
  name: string;
  h1?: string;
  description: string;
  minGames?: number;
  isFilterHub?: boolean;
  match: (g: RecommendedGame) => boolean;
}

export function slugify(s: string): string {
  return String(s ?? "")
    .toLowerCase()
    .replace(/['’™®©]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72) || "game";
}

export function makeDealSlug(title: string, steamAppId?: string, gameId?: string): string {
  const base = slugify(title);
  const suffix = steamAppId ? String(steamAppId).replace(/[^0-9]/g, "") : gameId ? String(gameId).replace(/[^0-9]/g, "") : "";
  return suffix ? `${base}-${suffix}` : base;
}

export function isCuratedDeal(d: DealItem): boolean {
  return d.savingsPct >= 50 && (Boolean(d.steamAppId) || d.steamRatingPercent >= 60);
}

export const GENRES: GenreDef[] = [
  { slug: "shooter", name: "Shooter", description: "Top free-to-play FPS, tactical, and hero shooters on PC and browser.", match: (g) => /shooter/i.test(g.genre) },
  { slug: "mmorpg", name: "MMORPG", description: "Best free-to-play massively multiplayer online RPGs with open worlds and raids.", match: (g) => /mmorpg|mmo\b|mmoarpg/i.test(g.genre) },
  { slug: "rpg", name: "RPG", description: "Free action RPGs, dungeon crawlers, and fantasy adventures worth playing.", match: (g) => /rpg|dungeon|fantasy/i.test(g.genre) },
  { slug: "strategy", name: "Strategy", description: "Free strategy, RTS, tower defense, and tactical war games.", match: (g) => /strategy/i.test(g.genre) },
  { slug: "moba", name: "MOBA", description: "Competitive free-to-play arena battlers and team MOBAs.", match: (g) => /moba/i.test(g.genre) },
  { slug: "battle-royale", name: "Battle Royale", description: "Free battle royale survival shooters and last-player-standing arenas.", match: (g) => /battle royale/i.test(g.genre) },
  { slug: "anime", name: "Anime", description: "Free-to-play anime-styled RPGs, gacha adventures, and cel-shaded action games.", match: (g) => /anime|genshin|honkai|wuthering|tower of fantasy|naruto|dragon ball|bleach|gacha|cel-shaded|manga|waifu/i.test(g.title + " " + g.description + " " + g.genre) },
  { slug: "racing", name: "Racing", description: "Free arcade racers, street drifting, and motorsport games.", match: (g) => /racing/i.test(g.genre) },
  { slug: "sports", name: "Sports", description: "Free-to-play football, basketball, and competitive sports games.", match: (g) => /sports/i.test(g.genre) },
  { slug: "card-game", name: "Card Game", description: "Free digital CCGs, deckbuilders, and tactical card battlers.", match: (g) => /card/i.test(g.genre) },
];

export const FILTER_HUBS: GenreDef[] = [
  {
    slug: "browser",
    name: "Browser Games",
    h1: "Free Browser Games — Play Online, No Download",
    description: "Play the best free-to-play web browser games right away with zero downloads or installs. Updated automatically from our 420+ free game catalog.",
    minGames: 10,
    isFilterHub: true,
    match: (g) => /browser/i.test(g.platform),
  },
  {
    slug: "browser-mmorpg",
    name: "Browser MMORPGs",
    h1: "Best Free Browser MMORPGs (No Download)",
    description: "Free-to-play browser MMORPGs you can play directly in Chrome, Firefox, or Edge without downloading huge clients.",
    minGames: 10,
    isFilterHub: true,
    match: (g) => /browser/i.test(g.platform) && /mmorpg|mmo\b|mmoarpg/i.test(g.genre),
  },
  {
    slug: "browser-strategy",
    name: "Browser Strategy",
    h1: "Best Free Browser Strategy Games (No Download)",
    description: "Build empires, command armies, and play free online strategy games directly in your web browser.",
    minGames: 10,
    isFilterHub: true,
    match: (g) => /browser/i.test(g.platform) && /strategy/i.test(g.genre),
  },
  {
    slug: "browser-shooter",
    name: "Browser Shooters",
    h1: "Best Free Browser Shooter Games (No Download)",
    description: "Fast-paced free FPS and shooter games playable directly in your web browser.",
    minGames: 10,
    isFilterHub: true,
    match: (g) => /browser/i.test(g.platform) && /shooter/i.test(g.genre),
  },
  {
    slug: "low-spec-pc",
    name: "Low-Spec PC Games",
    h1: "Best Free Low-Spec PC Games (4GB RAM or Less)",
    description: "Lightweight free-to-play PC and browser games that run smoothly on laptops, older desktops, integrated graphics, and 4GB RAM systems.",
    minGames: 10,
    isFilterHub: true,
    match: (g) => {
      const hay = (g.platform + " " + g.genre + " " + g.description).toLowerCase();
      const year = Number((g.releaseDate || "").slice(0, 4)) || 9999;
      return /browser|card|2d|pixel|retro|turn-based|isometric/i.test(hay) || (year > 2000 && year <= 2017 && /pc/i.test(g.platform));
    },
  },
  {
    slug: "free-anime-pc",
    name: "Free Anime PC Games",
    h1: "Best Free Anime PC Games to Play Right Now",
    description: "Top free-to-play anime RPGs, action games, and gacha worlds on PC (Windows).",
    minGames: 10,
    isFilterHub: true,
    match: (g) => /pc/i.test(g.platform) && /anime|genshin|honkai|wuthering|tower of fantasy|naruto|dragon ball|bleach|gacha|cel-shaded|manga|waifu/i.test(g.title + " " + g.description + " " + g.genre),
  },
  {
    slug: "free-battle-royale",
    name: "Free Battle Royale",
    h1: "Best Free Battle Royale Games on PC & Browser",
    description: "Drop in and outlast the lobby in the best free-to-play battle royale shooters and survival arenas.",
    minGames: 10,
    isFilterHub: true,
    match: (g) => /battle royale/i.test(g.genre + " " + g.title + " " + g.description),
  },
];

export const ALL_GAME_HUBS: GenreDef[] = [...GENRES, ...FILTER_HUBS];

export function getGenreDef(slug: string): GenreDef | undefined {
  return ALL_GAME_HUBS.find((g) => g.slug === slug);
}

export function getActiveFilterHubs(games: RecommendedGame[]): { hub: GenreDef; count: number }[] {
  return FILTER_HUBS
    .map((hub) => ({ hub, count: games.filter(hub.match).length }))
    .filter((x) => x.count >= (x.hub.minGames ?? 10));
}

// ---------- In-memory isolate cache (5 min TTL) ----------
const MEM_TTL_MS = 5 * 60 * 1000;
const memCache = new Map<string, { at: number; value: unknown }>();

function memGet<T>(key: string): T | null {
  const hit = memCache.get(key);
  if (hit && Date.now() - hit.at < MEM_TTL_MS) return hit.value as T;
  return null;
}
function memSet<T>(key: string, value: T): void {
  memCache.set(key, { at: Date.now(), value });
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
  memSet(key, payload);
  if (!env.DB) return false;
  try {
    const nowSec = Math.floor(Date.now() / 1000);
    await env.DB.prepare(
      "INSERT INTO content_cache (key, payload, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at"
    ).bind(key, JSON.stringify(payload), nowSec).run();
    return true;
  } catch {
    return false;
  }
}

// ---------- Fetch helpers ----------
async function fetchJson(url: string, timeoutMs = 8000): Promise<any> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ac.signal,
      headers: { "User-Agent": "LootDrop/2.0 (+https://lootdrop.web.id)", Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

async function fetchText(url: string, timeoutMs = 8000): Promise<string> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ac.signal,
      headers: { "User-Agent": "LootDrop/2.0 (+https://lootdrop.web.id)", Accept: "application/rss+xml, application/xml, text/xml, */*" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(t);
  }
}

// ---------- 1. Free Games (cached in D1, fallback to live/snapshot) ----------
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

// ---------- 2. Big PC & Steam Deals (CheapShark, 3 pages -> ~120-160 curated deals) ----------
const CHEAPSHARK_DEALS_BASE = "https://www.cheapshark.com/api/1.0/deals?onSale=1&lowerPrice=0&steamRating=60&pageSize=60&sortBy=Deal%20Rating";
const CHEAPSHARK_STORES_URL = "https://www.cheapshark.com/api/1.0/stores";

const DEFAULT_STORES: Record<string, string> = {
  "1": "Steam", "2": "GamersGate", "3": "GreenManGaming", "7": "GOG", "8": "EA App",
  "11": "Humble Store", "13": "Ubisoft", "15": "Fanatical", "21": "WinGameStore",
  "23": "GameBillet", "24": "Voidu", "25": "Epic Games", "27": "Gamesplanet",
  "28": "Gamesload", "29": "2Game", "30": "IndieGala", "31": "Blizzard", "33": "DLGamer", "34": "Noctre", "35": "DreamGame",
};

function normalizeDeal(d: any, storeMap: Record<string, string>): DealItem {
  const storeId = String(d.storeID ?? "1");
  const steamAppId = d.steamAppID ? String(d.steamAppID) : "";
  const gameId = String(d.gameID ?? "");
  const title = String(d.title ?? "").trim();
  const thumb = steamAppId
    ? `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${steamAppId}/header.jpg`
    : String(d.thumb ?? "");
  const relSec = Number(d.releaseDate || 0);
  const releaseDate = relSec > 100000000 ? new Date(relSec * 1000).toISOString().slice(0, 10) : null;
  return {
    id: `cs-${d.dealID}`,
    slug: makeDealSlug(title, steamAppId, gameId),
    gameId,
    steamAppId,
    title,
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
    steamRatingCount: Number(d.steamRatingCount || 0),
    dealRating: String(d.dealRating || "0"),
    releaseDate,
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchCheapSharkDeals(): Promise<DealsResult> {
  const storeMap: Record<string, string> = { ...DEFAULT_STORES };
  const rawAll: any[] = [];
  // Fetch sequentially with a short pause so CheapShark does not 429 burst requests from Worker IPs.
  for (const page of [0, 1, 2]) {
    try {
      const arr = await fetchJson(`${CHEAPSHARK_DEALS_BASE}&pageNumber=${page}`, 9000);
      if (Array.isArray(arr)) rawAll.push(...arr);
    } catch {
      if (page === 0) {
        await sleep(700);
        try {
          const fallbackArr = await fetchJson("https://www.cheapshark.com/api/1.0/deals?onSale=1&lowerPrice=0&upperPrice=25&pageSize=60&sortBy=Deal%20Rating", 9000);
          if (Array.isArray(fallbackArr)) rawAll.push(...fallbackArr);
        } catch {
          // ignore
        }
      }
      break;
    }
    if (page < 2) await sleep(450);
  }
  if (rawAll.length === 0) {
    return { deals: [], fetchedAt: new Date().toISOString(), fallback: true, source: "cheapshark" };
  }

  const bySlug = new Map<string, DealItem>();
  for (const raw of rawAll) {
    if (!raw || !raw.title || !raw.dealID) continue;
    const item = normalizeDeal(raw, storeMap);
    if (item.savingsPct < 50) continue;
    const existing = bySlug.get(item.slug);
    if (!existing) {
      bySlug.set(item.slug, item);
    } else {
      const offer: DealStoreOffer = {
        storeName: item.storeName,
        storeId: item.storeId,
        salePrice: item.salePrice,
        normalPrice: item.normalPrice,
        savingsPct: item.savingsPct,
        dealUrl: item.dealUrl,
      };
      const existingPrice = Number(existing.salePrice.replace(/[^0-9.]/g, "")) || 9999;
      const newPrice = Number(item.salePrice.replace(/[^0-9.]/g, "")) || 9999;
      if (newPrice < existingPrice) {
        const prevOffer: DealStoreOffer = {
          storeName: existing.storeName,
          storeId: existing.storeId,
          salePrice: existing.salePrice,
          normalPrice: existing.normalPrice,
          savingsPct: existing.savingsPct,
          dealUrl: existing.dealUrl,
        };
        const others = [prevOffer, ...(existing.otherStores || [])].filter((o) => o.storeId !== item.storeId);
        bySlug.set(item.slug, { ...item, otherStores: others.slice(0, 5) });
      } else if (existing.storeId !== item.storeId && !(existing.otherStores || []).some((o) => o.storeId === item.storeId)) {
        existing.otherStores = [...(existing.otherStores || []), offer].slice(0, 5);
      }
    }
  }

  const deals = Array.from(bySlug.values()).slice(0, 150);
  return { deals, fetchedAt: new Date().toISOString(), fallback: deals.length === 0, source: "cheapshark" };
}

// ---------- 2b. Steam Store specials fallback ----------
// CheapShark started answering Worker/datacenter requests with a Cloudflare bot challenge (HTTP 403),
// which froze the deals cache. Steam's own public specials search is used when CheapShark fails.
const STEAM_SPECIALS_URL = "https://store.steampowered.com/search/results/?query&count=50&specials=1&cc=us&l=english&start=";

function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

export function parseSteamSpecials(htmlText: string): DealItem[] {
  const out: DealItem[] = [];
  const rowRe = /<a href="https:\/\/store\.steampowered\.com\/app\/(\d+)\/[^"]*"([\s\S]*?)<\/a>/g;
  let m: RegExpExecArray | null;
  while ((m = rowRe.exec(htmlText))) {
    const appId = m[1];
    const body = m[2];
    const title = decodeEntities((body.match(/<span class="title">([^<]*)<\/span>/) || [])[1] || "").trim();
    const discount = Number((body.match(/data-discount="(\d+)"/) || [])[1] || 0);
    const original = ((body.match(/discount_original_price">([^<]*)</) || [])[1] || "").trim();
    const final = ((body.match(/discount_final_price">([^<]*)</) || [])[1] || "").trim();
    if (!title || !appId || discount < 50 || !original || !final) continue;
    const rv = body.match(/data-tooltip-html="([^&<]*?)&lt;br&gt;(\d+)% of the ([\d,]+)/);
    out.push({
      id: `steam-${appId}`,
      slug: makeDealSlug(title, appId),
      gameId: "",
      steamAppId: appId,
      title,
      salePrice: decodeEntities(final),
      normalPrice: decodeEntities(original),
      savingsPct: discount,
      storeName: "Steam",
      storeId: "1",
      dealUrl: `https://store.steampowered.com/app/${appId}/`,
      thumb: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`,
      metacriticScore: 0,
      steamRatingText: rv ? decodeEntities(rv[1]).trim() : "",
      steamRatingPercent: rv ? Number(rv[2]) : 0,
      steamRatingCount: rv ? Number(rv[3].replace(/,/g, "")) : 0,
      dealRating: "0",
      releaseDate: null,
    });
  }
  return out;
}

export async function fetchSteamSpecialDeals(): Promise<DealsResult> {
  const bySlug = new Map<string, DealItem>();
  for (const start of [0, 50, 100]) {
    try {
      const text = await fetchText(STEAM_SPECIALS_URL + start, 9000);
      for (const d of parseSteamSpecials(text)) if (!bySlug.has(d.slug)) bySlug.set(d.slug, d);
    } catch {
      break;
    }
  }
  const deals = Array.from(bySlug.values())
    .sort((a, b) => b.savingsPct - a.savingsPct || b.steamRatingPercent - a.steamRatingPercent)
    .slice(0, 150);
  return { deals, fetchedAt: new Date().toISOString(), fallback: deals.length === 0, source: "steam" };
}

/** CheapShark first (multi-store comparison); Steam Store specials when CheapShark is blocked or empty. */
export async function fetchLiveDeals(): Promise<DealsResult> {
  const cs = await fetchCheapSharkDeals().catch((): DealsResult => ({ deals: [], fetchedAt: new Date().toISOString(), fallback: true }));
  if (cs.deals.length > 0) return cs;
  const steam = await fetchSteamSpecialDeals().catch((): DealsResult => ({ deals: [], fetchedAt: new Date().toISOString(), fallback: true }));
  if (steam.deals.length > 0) return steam;
  return { deals: [], fetchedAt: new Date().toISOString(), fallback: true };
}

/** Deals older than this are never shown as live (cron runs every 2 hours). */
export const DEALS_MAX_AGE_MS = 8 * 3600 * 1000;
/** When the saved copy is older than this, try a live refresh while serving the request (no D1 write). */
const DEALS_REFRESH_AFTER_MS = 3 * 3600 * 1000;

export function dealsAgeMs(d: { fetchedAt?: string } | null, now = Date.now()): number {
  const t = d?.fetchedAt ? Date.parse(d.fetchedAt) : NaN;
  return Number.isFinite(t) ? now - t : Number.POSITIVE_INFINITY;
}

function fixDealSlugs(d: DealsResult): DealsResult {
  return {
    ...d,
    deals: d.deals.map((x) => (x.slug ? x : { ...x, slug: makeDealSlug(x.title, x.steamAppId, x.gameId) })),
  };
}

let dealsRefreshInFlight: Promise<DealsResult> | null = null;

export async function getCachedDeals(env: StatsEnv): Promise<DealsResult> {
  const hit = memGet<DealsResult>("deals");
  if (hit && dealsAgeMs(hit) <= DEALS_REFRESH_AFTER_MS) return hit;
  const d1raw = await readD1Cache<DealsResult>(env, "deals");
  const d1 = d1raw && Array.isArray(d1raw.deals) && d1raw.deals.length > 0 ? fixDealSlugs(d1raw) : null;
  if (d1 && dealsAgeMs(d1) <= DEALS_REFRESH_AFTER_MS) {
    memSet("deals", d1);
    return d1;
  }
  // Saved copy is missing or getting old: refresh live (CheapShark, then Steam) and keep it in memory only.
  if (!dealsRefreshInFlight) {
    dealsRefreshInFlight = fetchLiveDeals()
      .catch((): DealsResult => ({ deals: [], fetchedAt: new Date().toISOString(), fallback: true }))
      .finally(() => { dealsRefreshInFlight = null; });
  }
  const live = await dealsRefreshInFlight;
  if (live.deals.length > 0) {
    memSet("deals", live);
    return live;
  }
  // Every source failed. Show the saved copy only while it is still recent; never present stale deals as live.
  if (d1 && dealsAgeMs(d1) <= DEALS_MAX_AGE_MS) {
    memSet("deals", { ...d1, fallback: true });
    return { ...d1, fallback: true };
  }
  return { deals: [], fetchedAt: d1?.fetchedAt || new Date().toISOString(), fallback: true, stale: Boolean(d1) };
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


// ---------- 4b. MediaWiki live code sync (free, no-auth JSON APIs) ----------
interface WikiEndpoint {
  slug: string;
  url: string;
  wiki: string;
}

const WIKI_CODE_ENDPOINTS: WikiEndpoint[] = [
  { slug: "fisch", url: "https://fischipedia.org/w/api.php?action=parse&page=Codes&prop=wikitext&format=json", wiki: "Fischipedia" },
  { slug: "dress-to-impress", url: "https://dti-dress-to-impress.fandom.com/api.php?action=parse&page=Codes&prop=wikitext&format=json", wiki: "Dress to Impress Wiki" },
  { slug: "blox-fruits", url: "https://blox-fruits.fandom.com/api.php?action=parse&page=Codes&prop=wikitext&format=json", wiki: "Blox Fruits Wiki" },
  { slug: "wuthering-waves", url: "https://wutheringwaves.wiki.gg/api.php?action=parse&page=Redemption_Code&prop=wikitext&format=json", wiki: "Wuthering Waves Wiki" },
  { slug: "cookie-run-kingdom", url: "https://cookierunkingdom.fandom.com/api.php?action=parse&page=Coupon_Codes&prop=wikitext&format=json", wiki: "Cookie Run: Kingdom Wiki" },
];

export const WIKI_CODE_SLUGS = WIKI_CODE_ENDPOINTS.map((e) => e.slug);

async function fetchWikiCodes(prev: LiveCodesResult | null): Promise<Map<string, { active: CodeEntry[]; expired: CodeEntry[]; wiki: string }>> {
  const out = new Map<string, { active: CodeEntry[]; expired: CodeEntry[]; wiki: string }>();
  await Promise.all(
    WIKI_CODE_ENDPOINTS.map(async (ep) => {
      try {
        const json = await fetchJson(ep.url, 9000);
        const wt = json?.parse?.wikitext?.["*"];
        if (typeof wt !== "string" || wt.length < 50) throw new Error("no wikitext");
        const parsed = parseWikiCodes(wt);
        if (!parsed.foundActiveTable) throw new Error("no active table");
        out.set(ep.slug, { active: parsed.active, expired: parsed.expired, wiki: ep.wiki });
      } catch {
        // Wiki timed out or changed layout: keep the last good live list from D1 if we have one.
        const old = prev?.liveUpdatedSlugs?.includes(ep.slug) ? prev.games.find((g) => g.slug === ep.slug) : undefined;
        if (old) out.set(ep.slug, { active: old.active, expired: old.expired, wiki: ep.wiki });
      }
    })
  );
  return out;
}

export async function fetchLiveCodes(prev: LiveCodesResult | null = null): Promise<LiveCodesResult> {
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

  const wikiMap = await fetchWikiCodes(prev);
  for (const slug of wikiMap.keys()) liveUpdatedSlugs.push(slug);

  const games: GameCodes[] = GAMES.map((base) => {
    const wiki = wikiMap.get(base.slug);
    if (wiki) {
      // Live wiki list fully replaces the seed list so stale seed codes never linger.
      return {
        ...base,
        active: wiki.active,
        expired: wiki.expired.length ? wiki.expired : base.expired.filter((e) => !wiki.active.some((a) => a.code.toUpperCase() === e.code.toUpperCase())),
        sourceNote: `Auto-synced every 2 hours from the community ${wiki.wiki} code list. Only codes listed as active there are shown.`,
      };
    }
    const live = liveMap.get(base.slug);
    if (!live) return base;
    const seen = new Set(live.active.map((x) => x.code.toUpperCase()));
    const expiredSet = new Set(live.expired.map((x) => x.code.toUpperCase()));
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
    const have = new Set(d1.games.map((g) => g.slug));
    const missing = GAMES.filter((g) => !have.has(g.slug));
    const merged = missing.length ? { ...d1, games: [...d1.games, ...missing] } : d1;
    memSet("live_codes", merged);
    return merged;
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

// ---------- 6. Epic Games Persistent Archive (D1) ----------
export function mergeEpicArchive(prev: EpicArchiveResult | null, fg: FreeGamesResult): EpicArchiveResult {
  const nowIso = fg.fetchedAt || new Date().toISOString();
  const bySlug = new Map<string, EpicArchiveItem>();

  for (const item of prev?.items || []) {
    bySlug.set(item.slug, { ...item, status: "ended" });
  }

  const upsert = (g: FreeGame, status: "active" | "upcoming") => {
    const slug = slugify(g.title);
    const old = bySlug.get(slug);
    bySlug.set(slug, {
      slug,
      title: g.title,
      image: g.image || old?.image || "",
      description: g.description || old?.description || "",
      url: g.url || old?.url || "https://store.epicgames.com/en-US/free-games",
      worth: g.worth || old?.worth || null,
      firstSeen: old?.firstSeen || g.published || nowIso,
      endDate: g.endDate || old?.endDate || null,
      status,
    });
  };

  for (const g of fg.games) {
    if (g.source === "epic" || /epic/i.test(g.store)) upsert(g, "active");
  }
  for (const g of fg.upcoming) {
    upsert(g, "upcoming");
  }

  const order = { active: 0, upcoming: 1, ended: 2 };
  const items = Array.from(bySlug.values())
    .sort((a, b) => order[a.status] - order[b.status] || Date.parse(b.firstSeen) - Date.parse(a.firstSeen))
    .slice(0, 300);

  return { items, fetchedAt: nowIso };
}

export async function getCachedEpicArchive(env: StatsEnv): Promise<EpicArchiveResult> {
  const hit = memGet<EpicArchiveResult>("epic_archive");
  if (hit) return hit;
  const d1 = await readD1Cache<EpicArchiveResult>(env, "epic_archive");
  if (d1 && Array.isArray(d1.items) && d1.items.length > 0) {
    memSet("epic_archive", d1);
    return d1;
  }
  const fg = await getCachedFreeGames(env);
  const derived = mergeEpicArchive(null, fg);
  memSet("epic_archive", derived);
  return derived;
}

// ---------- 7. Live Trending Free Steam Games (Steam Web API) ----------
const STEAM_MOST_PLAYED_URL = "https://api.steampowered.com/ISteamChartsService/GetMostPlayedGames/v1/";
const KNOWN_FREE_STEAM_APPS = new Set([730, 570, 578080, 440, 1172470, 230410, 1085660, 236390, 1599340, 2767030, 2073850, 1422450, 1938090, 1665460, 291550, 1284210, 238960, 304930, 444090, 444200, 1203220, 1568590, 386360, 990080, 1366540]);

export async function fetchLiveTrendingSteam(): Promise<TrendingSteamResult> {
  const fetchedAt = new Date().toISOString();
  try {
    const raw = await fetchJson(STEAM_MOST_PLAYED_URL, 8000);
    const ranks: any[] = Array.isArray(raw?.response?.ranks) ? raw.response.ranks.slice(0, 40) : [];
    if (ranks.length === 0) return { games: [], fetchedAt, fallback: true };

    const appIds = ranks.map((r) => Number(r.appid)).filter((id) => id > 0);
    const infoMap = new Map<number, { name: string; isFree: boolean }>();
    try {
      const inputJson = encodeURIComponent(JSON.stringify({
        ids: appIds.map((appid) => ({ appid })),
        context: { language: "english", country_code: "US" },
        data_request: { include_basic_info: true },
      }));
      const browse = await fetchJson(`https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${inputJson}`, 8000);
      const items: any[] = Array.isArray(browse?.response?.store_items) ? browse.response.store_items : [];
      for (const it of items) {
        if (it?.appid && it?.name) {
          infoMap.set(Number(it.appid), {
            name: String(it.name).trim(),
            isFree: Boolean(it.is_free) || KNOWN_FREE_STEAM_APPS.has(Number(it.appid)),
          });
        }
      }
    } catch {
      // Safe fallback: use known app names/IDs if store browse is rate-limited
    }

    const games: TrendingSteamGame[] = ranks
      .map((r) => {
        const appId = Number(r.appid);
        const info = infoMap.get(appId);
        if (!info?.name) return null;
        return {
          rank: Number(r.rank || 0),
          lastWeekRank: Number(r.last_week_rank || 0),
          appId,
          name: info.name,
          peakPlayers: Number(r.peak_in_game || 0),
          isFree: info.isFree,
          thumb: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`,
          thumbFallback: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/capsule_231x87.jpg`,
          storeUrl: `https://store.steampowered.com/app/${appId}/`,
        };
      })
      .filter((x): x is TrendingSteamGame => x !== null);

    return { games, fetchedAt, fallback: games.length === 0 };
  } catch {
    return { games: [], fetchedAt, fallback: true };
  }
}

export async function getCachedTrendingSteam(env: StatsEnv): Promise<TrendingSteamResult> {
  const hit = memGet<TrendingSteamResult>("trending_steam");
  if (hit) return hit;
  const d1 = await readD1Cache<TrendingSteamResult>(env, "trending_steam");
  if (d1 && Array.isArray(d1.games) && d1.games.length > 0) {
    memSet("trending_steam", d1);
    return d1;
  }
  const live = await fetchLiveTrendingSteam();
  memSet("trending_steam", live);
  return live;
}

// ---------- 8. Free In-Game Loot & Twitch Drops (GamerPower Loot API) ----------
const GAMERPOWER_LOOT_URL = "https://www.gamerpower.com/api/giveaways?type=loot";

function toIsoDate(d: string | null | undefined): string | null {
  if (!d || d === "N/A") return null;
  const t = Date.parse(d.includes("T") ? d : d.replace(" ", "T") + "Z");
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

export async function fetchLiveLootDrops(): Promise<LootDropsResult> {
  const fetchedAt = new Date().toISOString();
  try {
    const raw = await fetchJson(GAMERPOWER_LOOT_URL, 8000);
    if (!Array.isArray(raw)) return { items: [], fetchedAt, fallback: true };
    const items: LootDropItem[] = raw
      .filter((g: any) => g && g.status !== "Expired" && g.title && (g.open_giveaway_url || g.gamerpower_url))
      .map((g: any) => ({
        id: `loot-${g.id}`,
        title: cleanTitle(String(g.title)),
        worth: g.worth && g.worth !== "N/A" ? String(g.worth) : null,
        image: String(g.image || g.thumbnail || ""),
        description: String(g.description || "").trim(),
        instructions: String(g.instructions || "").replace(/\r\n/g, " ").replace(/\s+/g, " ").trim(),
        url: String(g.open_giveaway_url || g.gamerpower_url),
        platforms: String(g.platforms || "PC").split(",").map((p: string) => p.trim()).filter(Boolean),
        kind: String(g.type || "DLC").trim(),
        endDate: toIsoDate(g.end_date),
        published: toIsoDate(g.published_date),
        users: Number(g.users || 0),
      }))
      .sort((a, b) => b.users - a.users)
      .slice(0, 60);
    return { items, fetchedAt, fallback: items.length === 0 };
  } catch {
    return { items: [], fetchedAt, fallback: true };
  }
}

export async function getCachedLootDrops(env: StatsEnv): Promise<LootDropsResult> {
  const hit = memGet<LootDropsResult>("loot_drops");
  if (hit) return hit;
  const d1 = await readD1Cache<LootDropsResult>(env, "loot_drops");
  if (d1 && Array.isArray(d1.items) && d1.items.length > 0) {
    memSet("loot_drops", d1);
    return d1;
  }
  const live = await fetchLiveLootDrops();
  memSet("loot_drops", live);
  return live;
}


// ---------- 8b. Live Twitch Drops campaigns (ttv-alerts public JSON, no auth) ----------
export interface TwitchDropCampaign {
  id: string;
  game: string;
  gameSlug: string;
  campaign: string;
  image: string;
  boxArt: string;
  rewardIcon: string;
  rewards: string[];
  rewardCount: number;
  watchMinutes: number | null;
  startAt: string | null;
  endAt: string | null;
  accountLinkUrl: string;
  watchUrl: string;
  detailsUrl: string;
}

export interface TwitchDropsResult {
  campaigns: TwitchDropCampaign[];
  gameCount: number;
  fetchedAt: string;
  sourceRefreshedAt: string | null;
  fallback: boolean;
}

const TWITCH_DROPS_URL = "https://api.ttv-alerts.com/drops/campaigns";
const TWITCH_DROPS_SNAPSHOT_URL = "https://raw.githubusercontent.com/SunkwiBOT/twitch-drops-api/main/drops.json";
function httpsUrl(u: unknown): string {
  const s = String(u ?? "").trim();
  return /^https:\/\//i.test(s) ? s : "";
}

export function normalizeTwitchCampaigns(json: any, now = Date.now()): TwitchDropCampaign[] {
  const list: any[] = Array.isArray(json?.campaigns) ? json.campaigns : Array.isArray(json) ? json : [];
  const out: TwitchDropCampaign[] = [];
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  for (const c of list) {
    const status = String(c?.status || "").toUpperCase();
    const startedUpcoming = status === "UPCOMING" && Number.isFinite(Date.parse(c?.startAt)) && Date.parse(c.startAt) <= now;
    if (!c || (status !== "ACTIVE" && !startedUpcoming)) continue;
    const end = Date.parse(c.endAt);
    if (Number.isFinite(end) && end <= now) continue;
    const start = Date.parse(c.startAt);
    if (Number.isFinite(start) && start > now) continue;
    const game = String(c.game?.name || "").trim();
    const name = String(c.name || "").trim();
    if (!game || !name) continue;
    const id = String(c.id || `${game}-${name}`);
    const key = `${game.toLowerCase()}|${name.toLowerCase()}|${c.startAt}|${c.endAt}`;
    if (seenIds.has(id) || seenKeys.has(key)) continue;
    seenIds.add(id);
    seenKeys.add(key);
    const drops: any[] = Array.isArray(c.drops) ? c.drops : [];
    const rewards: string[] = [];
    let rewardIcon = "";
    const minutes: number[] = [];
    for (const d of drops) {
      const m = Number(d?.requiredMinutes);
      if (Number.isFinite(m) && m > 0) minutes.push(m);
      for (const rw of Array.isArray(d?.rewards) ? d.rewards : []) {
        const rn = String(rw?.name || "").trim();
        if (rn && !rewards.some((x) => x.toLowerCase() === rn.toLowerCase())) rewards.push(rn);
        if (!rewardIcon) rewardIcon = httpsUrl(rw?.imageUrl);
      }
      if (!rewards.length && d?.name) rewards.push(String(d.name).trim());
    }
    const slug = String(c.game?.slug || "").trim();
    const allowed: any[] = Array.isArray(c.channels?.allowed) ? c.channels.allowed : [];
    const restricted = Boolean(c.channels?.isRestricted) && allowed.length > 0 && allowed[0]?.login;
    const watchUrl = restricted
      ? `https://www.twitch.tv/${encodeURIComponent(String(allowed[0].login))}`
      : slug
        ? `https://www.twitch.tv/directory/category/${encodeURIComponent(slug)}`
        : "https://www.twitch.tv/drops/inventory";
    out.push({
      id,
      game,
      gameSlug: slug,
      campaign: name,
      image: httpsUrl(c.imageUrl) || httpsUrl(c.game?.boxArtUrl),
      boxArt: httpsUrl(c.game?.boxArtUrl),
      rewardIcon,
      rewards: rewards.slice(0, 6),
      rewardCount: Math.max(rewards.length, drops.length),
      watchMinutes: minutes.length ? Math.min(...minutes) : null,
      startAt: Number.isFinite(start) ? new Date(start).toISOString() : null,
      endAt: Number.isFinite(end) ? new Date(end).toISOString() : null,
      accountLinkUrl: httpsUrl(c.accountLinkUrl),
      watchUrl,
      detailsUrl: httpsUrl(c.webUrl),
    });
  }
  // Ending soonest first keeps the page feeling fresh, but group nothing else.
  return out.sort((a, b) => (a.endAt ? Date.parse(a.endAt) : Infinity) - (b.endAt ? Date.parse(b.endAt) : Infinity));
}

export async function fetchLiveTwitchDrops(): Promise<TwitchDropsResult> {
  const fetchedAt = new Date().toISOString();
  try {
    let raw: any;
    try {
      raw = await fetchJson(TWITCH_DROPS_URL, 12000);
      if (!Array.isArray(raw?.campaigns)) throw new Error("bad payload");
    } catch {
      // Anonymous API limit is 1 request / 15 min per IP, and Cloudflare egress IPs are shared,
      // so fall back to the same dataset's GitHub snapshot (same flat format, refreshed ~every 15 min).
      raw = await fetchJson(TWITCH_DROPS_SNAPSHOT_URL, 15000);
    }
    const campaigns = normalizeTwitchCampaigns(raw);
    return {
      campaigns,
      gameCount: new Set(campaigns.map((c) => c.game.toLowerCase())).size,
      fetchedAt,
      sourceRefreshedAt: typeof raw?.refreshedAt === "string" ? raw.refreshedAt : null,
      fallback: campaigns.length === 0,
    };
  } catch {
    return { campaigns: [], gameCount: 0, fetchedAt, sourceRefreshedAt: null, fallback: true };
  }
}

export async function getCachedTwitchDrops(env: StatsEnv): Promise<TwitchDropsResult> {
  const hit = memGet<TwitchDropsResult>("twitch_drops");
  if (hit) return hit;
  const d1 = await readD1Cache<TwitchDropsResult>(env, "twitch_drops");
  if (d1 && Array.isArray(d1.campaigns) && d1.campaigns.length > 0) {
    memSet("twitch_drops", d1);
    return d1;
  }
  const live = await fetchLiveTwitchDrops();
  memSet("twitch_drops", live);
  return live;
}

// ---------- 9. Official YouTube Gaming Trailers (Free YouTube RSS) ----------
const YOUTUBE_FEEDS: { name: string; channelId: string }[] = [
  { name: "PlayStation", channelId: "UC-2Y8dQb0S6DtpxNgAKoJKA" },
  { name: "Xbox", channelId: "UCjBp_7RuDBUYbd1LegWEJ8g" },
  { name: "IGN", channelId: "UCKy1dAqELo0zrOtPkf0eTMw" },
  { name: "Nintendo", channelId: "UCGIY_O-8vW4rfX98KlMkvRg" },
  { name: "GameSpot", channelId: "UCbu2SsF-Or3Rsn3NxqODImw" },
];

export function parseYouTubeAtom(xml: string, channel: string, limit = 10): VideoItem[] {
  const items: VideoItem[] = [];
  const matches = xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi);
  for (const m of matches) {
    if (items.length >= limit) break;
    const block = m[1];
    const videoId = stripTags(extractTag(block, "yt:videoId"));
    const title = stripTags(extractTag(block, "title"));
    if (!videoId || !title) continue;
    const pubRaw = stripTags(extractTag(block, "published"));
    const parsed = Date.parse(pubRaw);
    const published = Number.isNaN(parsed) ? new Date().toISOString() : new Date(parsed).toISOString();
    items.push({
      id: `yt-${videoId}`,
      videoId,
      title,
      channel,
      url: `https://www.youtube.com/watch?v=${videoId}`,
      published,
      thumb: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      thumbFallback: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
    });
  }
  return items;
}

export async function fetchLiveVideos(): Promise<VideosResult> {
  const fetchedAt = new Date().toISOString();
  const res = await Promise.allSettled(
    YOUTUBE_FEEDS.map(async (f) => ({
      name: f.name,
      items: parseYouTubeAtom(
        await fetchText(`https://www.youtube.com/feeds/videos.xml?channel_id=${f.channelId}`, 7000),
        f.name,
        10
      ),
    }))
  );
  const all: VideoItem[] = [];
  const channels: string[] = [];
  const seen = new Set<string>();
  for (const r of res) {
    if (r.status === "fulfilled" && r.value.items.length > 0) {
      channels.push(r.value.name);
      for (const item of r.value.items) {
        if (seen.has(item.videoId)) continue;
        seen.add(item.videoId);
        all.push(item);
      }
    }
  }
  all.sort((a, b) => Date.parse(b.published) - Date.parse(a.published));
  return {
    items: all.slice(0, 36),
    channels,
    fetchedAt,
    fallback: all.length === 0,
  };
}

export async function getCachedVideos(env: StatsEnv): Promise<VideosResult> {
  const hit = memGet<VideosResult>("youtube_videos");
  if (hit) return hit;
  const d1 = await readD1Cache<VideosResult>(env, "youtube_videos");
  if (d1 && Array.isArray(d1.items) && d1.items.length > 0) {
    memSet("youtube_videos", d1);
    return d1;
  }
  const live = await fetchLiveVideos();
  memSet("youtube_videos", live);
  return live;
}

// ---------- 10. IndexNow Auto-Ping ----------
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


export const INDEXNOW_MAX_URLS = 100;
const INDEXNOW_MIN_BACKOFF_MS = 2 * 3600 * 1000;
const INDEXNOW_MAX_BACKOFF_MS = 24 * 3600 * 1000;

/**
 * One batched IndexNow submission per cron run, only when URLs really changed.
 * Unsent URLs stay pending. On 429 (or 5xx / network error) back off exponentially: 2h, 4h, 8h ... up to 24h.
 */
export async function runIndexNow(
  prev: IndexNowMeta,
  changed: string[],
  ping: (urls: string[]) => Promise<number | null> = pingIndexNow,
  now = Date.now(),
): Promise<Omit<IndexNowMeta, "knownIds">> {
  const pending = Array.from(new Set([...(prev.pendingUrls || []), ...changed]));
  const base = {
    lastPingAt: prev.lastPingAt,
    lastPingCount: prev.lastPingCount,
    lastPingStatus: prev.lastPingStatus,
  };
  if (pending.length === 0) {
    return { ...base, pendingUrls: [], backoffUntil: null, consecutiveFailures: 0 };
  }
  let backoffUntil = prev.backoffUntil ? Date.parse(prev.backoffUntil) : NaN;
  // Meta written before backoff existed: if the last ping was rate-limited or failed, wait 2h from it.
  if (!Number.isFinite(backoffUntil) && prev.backoffUntil === undefined && prev.lastPingAt && (prev.lastPingStatus === 429 || prev.lastPingStatus === null || (prev.lastPingStatus ?? 0) >= 500)) {
    backoffUntil = Date.parse(prev.lastPingAt) + INDEXNOW_MIN_BACKOFF_MS;
    if (now < backoffUntil) prev = { ...prev, backoffUntil: new Date(backoffUntil).toISOString(), consecutiveFailures: 1 };
  }
  if (Number.isFinite(backoffUntil) && now < backoffUntil) {
    return { ...base, pendingUrls: pending.slice(0, 500), backoffUntil: prev.backoffUntil, consecutiveFailures: prev.consecutiveFailures || 0 };
  }
  const batch = pending.slice(0, INDEXNOW_MAX_URLS);
  const rest = pending.slice(INDEXNOW_MAX_URLS);
  const status = await ping(batch);
  const ok = status !== null && status >= 200 && status < 300;
  if (ok) {
    return {
      lastPingAt: new Date(now).toISOString(),
      lastPingCount: batch.length,
      lastPingStatus: status,
      pendingUrls: rest,
      backoffUntil: null,
      consecutiveFailures: 0,
    };
  }
  const failures = (prev.consecutiveFailures || 0) + 1;
  const wait = Math.min(INDEXNOW_MIN_BACKOFF_MS * 2 ** (failures - 1), INDEXNOW_MAX_BACKOFF_MS);
  return {
    lastPingAt: new Date(now).toISOString(),
    lastPingCount: batch.length,
    lastPingStatus: status,
    pendingUrls: pending.slice(0, 500),
    backoffUntil: new Date(now + wait).toISOString(),
    consecutiveFailures: failures,
  };
}

// ---------- Master 2-Hour Cron Refresh ----------
export async function refreshAllContent(env: StatsEnv): Promise<{
  freeGames: number;
  deals: number;
  curatedDeals: number;
  recommendations: number;
  liveCodeSlugs: number;
  news: number;
  epicArchive: number;
  trendingSteam: number;
  lootDrops: number;
  twitchDrops: number;
  videos: number;
  indexNowPinged: number;
  indexNowStatus: number | null;
}> {
  const [fg, deals, recs, codes, news, trending, drops, twitch, videos, prevArchive, prevMeta] = await Promise.all([
    fetchLiveFreeGames(),
    fetchLiveDeals(),
    fetchLiveRecommendations(),
    fetchLiveCodes(await readD1Cache<LiveCodesResult>(env, "live_codes")),
    fetchLiveNews(),
    fetchLiveTrendingSteam(),
    fetchLiveLootDrops(),
    fetchLiveTwitchDrops(),
    fetchLiveVideos(),
    readD1Cache<EpicArchiveResult>(env, "epic_archive"),
    getIndexNowMeta(env),
  ]);

  const epicArchive = mergeEpicArchive(prevArchive, fg);

  const writes: Promise<unknown>[] = [];
  if (fg.games.length > 0) writes.push(writeD1Cache(env, "free_games", fg));
  if (deals.deals.length > 0) writes.push(writeD1Cache(env, "deals", deals));
  if (recs.games.length > 0) writes.push(writeD1Cache(env, "recommendations", recs));
  if (codes.games.length > 0) writes.push(writeD1Cache(env, "live_codes", codes));
  if (news.items.length > 0) writes.push(writeD1Cache(env, "news", news));
  if (epicArchive.items.length > 0) writes.push(writeD1Cache(env, "epic_archive", epicArchive));
  if (trending.games.length > 0) writes.push(writeD1Cache(env, "trending_steam", trending));
  if (drops.items.length > 0) writes.push(writeD1Cache(env, "loot_drops", drops));
  if (twitch.campaigns.length > 0) writes.push(writeD1Cache(env, "twitch_drops", twitch));
  if (videos.items.length > 0) writes.push(writeD1Cache(env, "youtube_videos", videos));
  await Promise.all(writes);

  // Detect new items for IndexNow (never ping /news since it is noindex)
  const prevSet = new Set(prevMeta.knownIds);
  const curatedDeals = deals.deals.filter(isCuratedDeal);
  const freshIds: string[] = [
    ...fg.games.map((g) => g.id),
    ...curatedDeals.slice(0, 60).map((d) => d.id),
    ...drops.items.slice(0, 30).map((d) => d.id),
    ...videos.items.slice(0, 20).map((v) => v.id),
    ...codes.games.flatMap((g) => g.active.map((c) => `code:${g.slug}:${c.code}`)),
  ];
  // If the deals source failed this run, keep previously known deal ids so they are not "new" again next run.
  const currentIds: string[] = deals.deals.length > 0
    ? freshIds
    : [...freshIds, ...prevMeta.knownIds.filter((id) => id.startsWith("cs-") || id.startsWith("steam-"))];

  const changedUrls = new Set<string>();
  const newFree = fg.games.filter((g) => !prevSet.has(g.id));
  if (newFree.length > 0) {
    changedUrls.add(`${SITE_URL}/`);
    changedUrls.add(`${SITE_URL}/free-games`);
    if (newFree.some((g) => /android|ios|mobile/i.test([g.store, ...g.platforms].join(" ")))) changedUrls.add(`${SITE_URL}/android`);
    if (newFree.some((g) => /steam/i.test([g.store, ...g.platforms].join(" ")))) changedUrls.add(`${SITE_URL}/free-games/steam`);
    if (newFree.some((g) => /epic/i.test([g.store, ...g.platforms].join(" ")))) {
      changedUrls.add(`${SITE_URL}/free-games/epic`);
      changedUrls.add(`${SITE_URL}/free-games/epic-next`);
      changedUrls.add(`${SITE_URL}/free-games/epic-archive`);
    }
  }
  const newDeals = curatedDeals.slice(0, 30).filter((d) => !prevSet.has(d.id));
  if (newDeals.length > 0) {
    changedUrls.add(`${SITE_URL}/`);
    changedUrls.add(`${SITE_URL}/deals`);
    for (const d of newDeals.slice(0, 25)) changedUrls.add(`${SITE_URL}/deal/${d.slug}`);
  }
  if (drops.items.slice(0, 20).some((d) => !prevSet.has(d.id))) {
    changedUrls.add(`${SITE_URL}/drops`);
  }
  if (videos.items.slice(0, 15).some((v) => !prevSet.has(v.id))) {
    changedUrls.add(`${SITE_URL}/videos`);
  }
  for (const g of codes.games) {
    if (g.active.some((c) => !prevSet.has(`code:${g.slug}:${c.code}`))) {
      changedUrls.add(`${SITE_URL}/codes`);
      changedUrls.add(`${SITE_URL}/codes/${g.slug}`);
    }
  }
  if (prevMeta.knownIds.length === 0 || !prevSet.has("phase2-seeded")) {
    for (const p of [
      "/", "/free-games", "/free-games/epic-next", "/free-games/epic-archive",
      "/android", "/deals", "/drops", "/videos", "/trending-free", "/steam-sale-countdown",
      "/codes", "/codes/fisch", "/codes/cookie-run-kingdom", "/recommendations", "/games/browser", "/games/low-spec-pc", "/daily",
    ]) {
      changedUrls.add(`${SITE_URL}${p}`);
    }
  }

  const indexNow = await runIndexNow(prevMeta, Array.from(changedUrls));
  const pingStatus = indexNow.lastPingStatus;
  const urlsToPing = Array.from(changedUrls);

  await writeD1Cache(env, "indexnow_meta", {
    ...indexNow,
    knownIds: ["phase2-seeded", ...currentIds].slice(0, 700),
  } satisfies IndexNowMeta);

  return {
    freeGames: fg.games.length,
    deals: deals.deals.length,
    curatedDeals: curatedDeals.length,
    recommendations: recs.games.length,
    liveCodeSlugs: codes.liveUpdatedSlugs.length,
    news: news.items.length,
    epicArchive: epicArchive.items.length,
    trendingSteam: trending.games.length,
    lootDrops: drops.items.length,
    twitchDrops: twitch.campaigns.length,
    videos: videos.items.length,
    indexNowPinged: urlsToPing.length,
    indexNowStatus: pingStatus,
  };
}
