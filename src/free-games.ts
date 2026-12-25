// Live free-game feed: GamerPower (PC + Android/iOS) + Epic Games Store, merged, cached, with a snapshot fallback.
import snapshot from "./data/free-games-snapshot.json";

export interface FreeGame {
  id: string;
  title: string;
  worth: string | null;
  image: string;
  description: string;
  url: string;
  platforms: string[];
  store: string;
  endDate: string | null; // ISO or null when no end date is listed
  published: string | null;
  source: "gamerpower" | "epic" | "snapshot";
  kind?: string; // Game | DLC | Early Access
}

export interface FreeGamesResult {
  games: FreeGame[];
  upcoming: FreeGame[];
  fetchedAt: string;
  sources: { gamerpower: boolean; epic: boolean; android?: boolean; ios?: boolean };
  fallback: boolean;
}

export const GAMERPOWER_URL = "https://www.gamerpower.com/api/giveaways?type=game&sort-by=popularity";
export const GAMERPOWER_ANDROID_URL = "https://www.gamerpower.com/api/giveaways?platform=android";
export const GAMERPOWER_IOS_URL = "https://www.gamerpower.com/api/giveaways?platform=ios";
export const EPIC_URL = "https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-US&country=US&allowCountries=US";
const CACHE_KEY = "https://lootdrop.cache/free-games-v2";
const FRESH_SECONDS = 2 * 60 * 60;

const STORE_PATTERNS: [RegExp, string][] = [
  [/epic/i, "Epic Games"],
  [/steam/i, "Steam"],
  [/gog/i, "GOG"],
  [/indiegala/i, "IndieGala"],
  [/itch/i, "itch.io"],
  [/stove/i, "STOVE"],
  [/ubisoft|uplay/i, "Ubisoft"],
  [/ea app|origin/i, "EA"],
  [/prime|amazon/i, "Prime Gaming"],
  [/playstation|ps4|ps5|psn/i, "PlayStation"],
  [/xbox/i, "Xbox"],
  [/switch|nintendo/i, "Switch"],
  [/android|ios|mobile|google play|app store/i, "Mobile"],
];

export function detectStore(title: string, platforms: string): string {
  const hay = `${title} ${platforms}`;
  for (const [re, name] of STORE_PATTERNS) if (re.test(hay)) return name;
  return "PC";
}

export function cleanTitle(title: string): string {
  return title
    .replace(/\s*\((?:IndieGala|Epic Games(?: Store)?|Steam|itch\.?io|GOG|Stove|Mobile|PC|VR|Rift|Quest|PSN|PlayStation|Xbox|Ubisoft|EA|Prime Gaming|Legacy|DRM-Free|Android|iOS)\)\s*/gi, " ")
    .replace(/\s*\((?:[^)]*(?:giveaway|key)[^)]*)\)\s*/gi, " ")
    .replace(/\s+(?:key\s+)?giveaway\s*$/i, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function toIso(d: string | null | undefined): string | null {
  if (!d || d === "N/A") return null;
  const t = Date.parse(d.includes("T") ? d : d.replace(" ", "T") + "Z");
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

export function normalizeGamerPower(raw: any[], opts: { includeAllTypes?: boolean } = {}): FreeGame[] {
  return raw
    .filter((g) => g && g.status !== "Expired" && (opts.includeAllTypes || (g.type ?? "Game") === "Game"))
    .map((g) => {
      const platforms = String(g.platforms ?? "PC").split(",").map((p: string) => p.trim()).filter(Boolean);
      const kind = String(g.type ?? "Game");
      return {
        id: `gp-${g.id}`,
        title: cleanTitle(String(g.title ?? "Untitled")),
        worth: g.worth && g.worth !== "N/A" ? String(g.worth) : null,
        image: String(g.image || g.thumbnail || ""),
        description: String(g.description ?? ""),
        url: String(g.open_giveaway_url || g.gamerpower_url || ""),
        platforms,
        store: detectStore(String(g.title ?? ""), String(g.platforms ?? "")),
        endDate: toIso(g.end_date),
        published: toIso(g.published_date),
        source: "gamerpower" as const,
        kind,
      };
    });
}

function epicSlug(e: any): string | null {
  const mappings = [...(e?.catalogNs?.mappings ?? []), ...(e?.offerMappings ?? [])];
  const candidates = [e?.productSlug, mappings[0]?.pageSlug, e?.urlSlug].map((x) => (x == null ? "" : String(x)));
  const slug = candidates.find((x) => /^[a-z0-9][a-z0-9-]*$/i.test(x));
  if (!slug) return null;
  return String(slug).replace(/\/home$/, "");
}

function epicImage(e: any): string {
  const imgs: any[] = e?.keyImages ?? [];
  const pick = imgs.find((i) => i.type === "OfferImageWide") || imgs.find((i) => i.type === "DieselStoreFrontWide") || imgs.find((i) => i.type === "Thumbnail") || imgs[0];
  return pick?.url ?? "";
}

function epicPrice(e: any): string | null {
  const p = e?.price?.totalPrice;
  if (!p || !p.originalPrice) return null;
  const fmt = p.currencyCode === "USD" || !p.currencyCode;
  return fmt ? `$${(p.originalPrice / 100).toFixed(2)}` : null;
}

export function normalizeEpic(json: any, now = Date.now()): { current: FreeGame[]; upcoming: FreeGame[] } {
  const els: any[] = json?.data?.Catalog?.searchStore?.elements ?? [];
  const current: FreeGame[] = [];
  const upcoming: FreeGame[] = [];
  for (const e of els) {
    const promos = e?.promotions;
    if (!promos) continue;
    const slug = epicSlug(e);
    const base = {
      id: `epic-${e.id}`,
      title: String(e.title ?? "Untitled"),
      worth: epicPrice(e),
      image: epicImage(e),
      description: String(e.description ?? ""),
      url: slug ? `https://store.epicgames.com/en-US/p/${slug}` : "https://store.epicgames.com/en-US/free-games",
      platforms: ["PC", "Epic Games Store"],
      store: "Epic Games",
      published: null,
      source: "epic" as const,
      kind: "Game",
    };
    for (const block of promos.promotionalOffers ?? []) {
      for (const o of block.promotionalOffers ?? []) {
        const free = o?.discountSetting?.discountPercentage === 0;
        const start = Date.parse(o.startDate);
        const end = Date.parse(o.endDate);
        if (free && start <= now && now < end) current.push({ ...base, endDate: new Date(end).toISOString() });
      }
    }
    for (const block of promos.upcomingPromotionalOffers ?? []) {
      for (const o of block.promotionalOffers ?? []) {
        if (o?.discountSetting?.discountPercentage === 0) {
          upcoming.push({ ...base, title: /^mystery game/i.test(base.title) ? "Mystery Game" : base.title, id: base.id + "-next", endDate: toIso(o.startDate), description: base.description || "Free on Epic Games Store soon." });
        }
      }
    }
  }
  return { current, upcoming };
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

export function mergeGames(gp: FreeGame[], epic: FreeGame[]): FreeGame[] {
  const out: FreeGame[] = [];
  const seenIds = new Set<string>();
  for (const g of gp) {
    if (seenIds.has(g.id)) continue;
    seenIds.add(g.id);
    out.push(g);
  }
  for (const e of epic) {
    const dup = out.find((g) => norm(g.title) === norm(e.title) || norm(g.title).startsWith(norm(e.title)));
    if (dup) {
      if (e.image) dup.image = e.image;
      if (e.url) dup.url = e.url;
      if (!dup.worth && e.worth) dup.worth = e.worth;
      if (e.endDate) dup.endDate = e.endDate;
    } else {
      out.push(e);
    }
  }
  return out;
}

export type PlatformHub = "android" | "steam" | "epic" | "pc" | "console";

export function filterFreeGamesByHub(games: FreeGame[], hub: PlatformHub): FreeGame[] {
  return games.filter((g) => {
    const hay = [g.store, ...g.platforms, g.title].join(" ").toLowerCase();
    if (hub === "android") {
      // Only real Android / iOS / mobile platform matches (never inferred from the title), and never
      // cross-platform console packs (PlayStation / Xbox / Switch) that merely also list mobile.
      const plats = g.platforms.join(" ").toLowerCase();
      const mobile = /android|ios|mobile|google play|app store/.test(plats);
      const console_ = /playstation|ps4|ps5|psn|xbox|nintendo|switch/.test(plats);
      return mobile && !console_;
    }
    if (hub === "steam") return /steam/.test(hay);
    if (hub === "epic") return /epic/.test(hay);
    if (hub === "console") return /playstation|ps4|ps5|psn|xbox|switch|nintendo/.test(hay);
    if (hub === "pc") return /pc|steam|epic|gog|indiegala|itch|ubisoft|ea|stove|windows|drm-free/.test(hay);
    return true;
  });
}

async function fetchJson(url: string, timeoutMs = 8000): Promise<any> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "LootDrop/1.0 (+https://lootdrop.web.id)", Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`${url} -> ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

export async function fetchLiveFreeGames(now = Date.now()): Promise<FreeGamesResult> {
  const [gpRes, gpAndRes, gpIosRes, epicRes] = await Promise.allSettled([
    fetchJson(GAMERPOWER_URL),
    fetchJson(GAMERPOWER_ANDROID_URL),
    fetchJson(GAMERPOWER_IOS_URL),
    fetchJson(EPIC_URL),
  ]);
  const gpOk = gpRes.status === "fulfilled" && Array.isArray(gpRes.value);
  const andOk = gpAndRes.status === "fulfilled" && Array.isArray(gpAndRes.value);
  const iosOk = gpIosRes.status === "fulfilled" && Array.isArray(gpIosRes.value);
  const epicOk = epicRes.status === "fulfilled" && !!epicRes.value?.data;

  const gpMain = gpOk ? normalizeGamerPower(gpRes.value) : [];
  const gpMobile = [
    ...(andOk ? normalizeGamerPower(gpAndRes.value, { includeAllTypes: true }) : []),
    ...(iosOk ? normalizeGamerPower(gpIosRes.value, { includeAllTypes: true }) : []),
  ];
  const epic = epicOk ? normalizeEpic(epicRes.value, now) : { current: [], upcoming: [] };
  let games = mergeGames([...gpMain, ...gpMobile], epic.current);
  let fallback = false;
  if (games.length === 0) {
    games = normalizeGamerPower(snapshot as any[]).map((g) => ({ ...g, source: "snapshot" as const }));
    fallback = true;
  }
  return {
    games,
    upcoming: epic.upcoming,
    fetchedAt: new Date(now).toISOString(),
    sources: { gamerpower: gpOk, epic: epicOk, android: andOk, ios: iosOk },
    fallback,
  };
}

/** Returns cached data when fresh; otherwise refetches. Falls back to stale cache, then snapshot. */
export async function getFreeGames(opts: { force?: boolean } = {}): Promise<FreeGamesResult> {
  const cache = (caches as any).default as Cache;
  const key = new Request(CACHE_KEY);
  let cached: FreeGamesResult | null = null;
  try {
    const hit = await cache.match(key);
    if (hit) cached = (await hit.json()) as FreeGamesResult;
  } catch {}
  if (cached && !opts.force) {
    const age = (Date.now() - Date.parse(cached.fetchedAt)) / 1000;
    if (age < FRESH_SECONDS && !cached.fallback) return cached;
  }
  try {
    const live = await fetchLiveFreeGames();
    if (live.fallback && cached && !cached.fallback) return cached;
    if (!live.fallback) {
      const res = new Response(JSON.stringify(live), {
        headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=86400" },
      });
      try { await cache.put(key, res); } catch {}
    }
    return live;
  } catch {
    if (cached) return cached;
    return {
      games: normalizeGamerPower(snapshot as any[]).map((g) => ({ ...g, source: "snapshot" as const })),
      upcoming: [],
      fetchedAt: new Date().toISOString(),
      sources: { gamerpower: false, epic: false },
      fallback: true,
    };
  }
}
