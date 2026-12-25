/**
 * Shared helpers for the LootDrop (https://lootdrop.web.id) clean gaming auto-posters:
 *   scripts/post-telegraph.mjs  (Telegraph, dedicated LootDrop account)
 *   scripts/post-rentry.mjs     (Rentry.co, no account)
 *
 * 100% separate from any other site: reads only public LootDrop pages/JSON, English only,
 * gaming only. Runs on GitHub Actions; no Cloudflare KV / Durable Objects involved.
 *
 * One run = ONE roundup for ONE theme, rotating:
 *   free  -> Free PC & Console Games Today
 *   deals -> Best Steam & PC Game Deals Today
 *   codes -> Working Roblox & Gacha Redeem Codes
 *   drops -> Active Twitch Drops & Free In-Game Loot
 * Every lootdrop.web.id link is checked for HTTP 200 before posting and carries
 * utm_source=<source>&utm_medium=referral&utm_campaign=organic.
 */
import { readFile, writeFile } from "node:fs/promises";

export const ORIGIN = "https://lootdrop.web.id";
export const THEMES = ["free", "deals", "codes", "drops"];
export const UA = "Mozilla/5.0 (compatible; LootDropPoster/1.0; +https://lootdrop.web.id)";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function decodeEntities(s) {
  return String(s ?? "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

const clean = (s) => decodeEntities(String(s ?? "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const stripNoise = (html) => html.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, "");

export async function getText(url, { tries = 3 } = {}) {
  let last = "";
  for (let i = 1; i <= tries; i++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": UA, accept: "*/*" }, redirect: "follow" });
      if (r.ok) return await r.text();
      last = `HTTP ${r.status}`;
      if (r.status === 404) break;
    } catch (e) {
      last = e.message;
    }
    await sleep(1500 * i);
  }
  throw new Error(`fetch ${url} failed: ${last}`);
}

export async function readJson(url, fallback) {
  try {
    return JSON.parse(await readFile(url, "utf8"));
  } catch {
    return fallback;
  }
}

export async function saveState(url, state) {
  await writeFile(url, `${JSON.stringify(state, null, 2)}\n`);
}

export function emptyState() {
  return { version: 1, runs: 0, posts: [] };
}

export function normalizeState(s) {
  const st = s && typeof s === "object" ? s : emptyState();
  if (!Array.isArray(st.posts)) st.posts = [];
  if (!Number.isInteger(st.runs) || st.runs < 0) st.runs = 0;
  return st;
}

/** Theme for this run: rotates free -> deals -> codes -> drops. Optional --theme= override. */
export function themeForRun(state, argv = process.argv) {
  const forced = (argv.find((a) => a.startsWith("--theme=")) || "").split("=")[1];
  if (forced && THEMES.includes(forced)) return forced;
  return THEMES[state.runs % THEMES.length];
}

export function utm(path, source) {
  const u = new URL(path, ORIGIN);
  u.searchParams.set("utm_source", source);
  u.searchParams.set("utm_medium", "referral");
  u.searchParams.set("utm_campaign", "organic");
  return u.toString();
}

export function dateLabel(d = new Date()) {
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** Sitemap paths on lootdrop.web.id (used to only link pages that exist). */
export async function sitemapPaths() {
  const xml = await getText(`${ORIGIN}/sitemap.xml`);
  const set = new Set();
  for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    try {
      const u = new URL(decodeEntities(m[1]));
      if (u.hostname === "lootdrop.web.id") set.add(u.pathname.replace(/\/$/, "") || "/");
    } catch {}
  }
  return set;
}

// ---------------------------------------------------------------- themes

async function buildFree(now) {
  const data = JSON.parse(await getText(`${ORIGIN}/api/free-games`));
  const games = Array.isArray(data.games) ? data.games : [];
  const upcoming = Array.isArray(data.upcoming) ? data.upcoming : [];
  const items = games
    .filter((g) => g && g.title && !/mobile app/i.test(g.title))
    .map((g) => {
      const bits = [];
      if (g.store) bits.push(clean(g.store));
      if (Array.isArray(g.platforms) && g.platforms.length) bits.push(clean(g.platforms.join(", ")));
      if (g.worth && g.worth !== "N/A") bits.push(`worth ${clean(g.worth)}`);
      if (g.endDate) bits.push(`until ${fmtDate(g.endDate)}`);
      if (g.kind && g.kind !== "Game") bits.push(clean(g.kind));
      return { key: String(g.id || g.title), title: clean(g.title), meta: bits.join(" · "), desc: clean(g.description).slice(0, 180), dlc: g.kind === "DLC" };
    });
  // Games first, then DLC/other freebies.
  items.sort((a, b) => (a.meta.includes("DLC") ? 1 : 0) - (b.meta.includes("DLC") ? 1 : 0));
  const next = upcoming.filter((u) => u && u.title).slice(0, 3).map((u) => ({
    title: clean(u.title),
    meta: [u.store ? clean(u.store) : "Epic Games", u.endDate ? `starts around ${fmtDate(u.endDate)}` : ""].filter(Boolean).join(" · "),
  }));
  return {
    theme: "free",
    title: `Free PC & Console Games Today – ${dateLabel(now)}`,
    intro: `Here are the free PC and console games you can claim right now, tracked live on LootDrop from Epic Games, Steam, IndieGala, itch.io, PlayStation and more. Grab them before the offers end.`,
    listHeading: "Free games to claim now",
    items,
    next,
    nextHeading: "Coming next on Epic Games",
    hubs: [
      { path: "/free-games", label: "All free games today" },
      { path: "/free-games/epic-next", label: "Next Epic Games free game countdown" },
      { path: "/free-games/epic", label: "Epic Games free games" },
      { path: "/free-games/steam", label: "Free Steam games" },
      { path: "/free-games/pc", label: "Free PC games" },
      { path: "/free-games/console", label: "Free console games" },
      { path: "/trending-free", label: "Trending free games" },
      { path: "/android", label: "Free Android games" },
    ],
    cta: "See every live free game, with direct claim links and end dates, on LootDrop:",
    max: 12,
  };
}

async function buildDeals() {
  const html = stripNoise(await getText(`${ORIGIN}/deals`));
  const items = [];
  for (const m of html.matchAll(/<article class="card"[^>]*>([\s\S]*?)<\/article>/g)) {
    const a = m[1];
    const t = a.match(/<a class="card-title-link" href="(\/deal\/[^"]+)">([\s\S]*?)<\/a>/);
    if (!t) continue;
    const off = clean((a.match(/class="off-deal">([^<]*)</) || [])[1]);
    const store = clean((a.match(/class="store-name">([^<]*)</) || [])[1]);
    const was = clean((a.match(/<s>([^<]*)<\/s>/) || [])[1]);
    const price = clean((a.match(/<span class="free">([^<]*)</) || [])[1]);
    const rating = clean((a.match(/class="rating-pill">([^<]*)</) || [])[1]).replace(/^★\s*/, "");
    const bits = [];
    if (price) bits.push(was ? `${price} (was ${was})` : price);
    if (off) bits.push(`${off.replace(/^-/, "")} off`);
    if (store) bits.push(store);
    if (rating) bits.push(`★ ${rating}`);
    items.push({ key: t[1], title: clean(t[2]), meta: bits.join(" · "), path: t[1] });
  }
  return {
    theme: "deals",
    title: `Best Steam & PC Game Deals Today – ${dateLabel(new Date())}`,
    intro: "The biggest PC and Steam game discounts right now, 70% off and more, tracked live on LootDrop across Steam and trusted PC stores. Prices change fast, so check the deal page before you buy.",
    listHeading: "Top discounts right now",
    items,
    hubs: [
      { path: "/deals", label: "All big PC & Steam deals" },
      { path: "/steam-sale-countdown", label: "Steam sale countdown" },
      { path: "/recommendations", label: "Game recommendations" },
      { path: "/free-games", label: "Free games today" },
    ],
    cta: "Browse every live deal with price history and store links on LootDrop:",
    max: 12,
  };
}

function activeSection(html) {
  const i = html.search(/<h2>Active (Codes|Rewards)<\/h2>/);
  if (i < 0) return "";
  let rest = html.slice(i);
  const end = rest.search(/<h2>Expired/);
  if (end > 0) rest = rest.slice(0, end);
  return rest;
}

async function buildCodes() {
  const index = stripNoise(await getText(`${ORIGIN}/codes`));
  const tiles = [];
  for (const m of index.matchAll(/<a class="game-tile" href="(\/codes\/[^"]+)">([\s\S]*?)<\/a>/g)) {
    const t = m[2];
    tiles.push({
      path: m[1],
      name: clean((t.match(/<h3>([\s\S]*?)<\/h3>/) || [])[1]),
      plats: [...t.matchAll(/<span class="plat">([^<]*)<\/span>/g)].map((x) => clean(x[1])),
      count: clean((t.match(/<b>(\d+)<\/b>/) || [])[1]),
    });
  }
  const items = [];
  for (const tile of tiles) {
    let codes = [];
    let rewards = false;
    try {
      const page = stripNoise(await getText(`${ORIGIN}${tile.path}`));
      const sec = activeSection(page);
      codes = [...sec.matchAll(/<td><code>([\s\S]*?)<\/code>([\s\S]*?)<\/td>\s*<td class="reward">([\s\S]*?)<\/td>/g)].map((r) => ({
        code: clean(r[1]),
        isNew: /tag new/.test(r[2]),
        reward: clean(r[3]).slice(0, 110),
      }));
      if (!codes.length) {
        rewards = true;
        codes = [...sec.matchAll(/<span class="code-text">([\s\S]*?)<\/span>\s*<\/td>\s*<td class="reward">([\s\S]*?)<\/td>/g)].map((r) => ({
          code: clean(r[1]),
          isNew: false,
          reward: clean(r[2]).slice(0, 80),
        }));
      }
    } catch (e) {
      console.warn(`codes page ${tile.path}: ${e.message}`);
    }
    if (!tile.name) continue;
    items.push({
      key: tile.path,
      title: `${tile.name} Codes`,
      meta: [tile.plats.join(", "), `${codes.length || tile.count || 0} active`].filter(Boolean).join(" · "),
      path: tile.path,
      codes: codes.slice(0, 8),
      rewards,
    });
  }
  return {
    theme: "codes",
    title: `Working Roblox & Gacha Redeem Codes – ${dateLabel(new Date())}`,
    intro: "Active redeem codes for Roblox hits like Blox Fruits, Dress to Impress and Fisch, plus gacha games like Genshin Impact, Honkai: Star Rail, Zenless Zone Zero and Wuthering Waves. Codes are community-listed and re-checked regularly on LootDrop.",
    listHeading: "Active codes by game",
    items,
    hubs: [
      { path: "/codes", label: "All active redeem codes" },
      { path: "/codes/blox-fruits", label: "Blox Fruits codes" },
      { path: "/codes/genshin-impact", label: "Genshin Impact codes" },
      { path: "/drops", label: "Twitch Drops & free loot" },
    ],
    cta: "Copy every active code with one tap on LootDrop:",
    max: 12,
  };
}

async function buildDrops() {
  const html = stripNoise(await getText(`${ORIGIN}/drops`));
  const now = Date.now();
  const items = [];
  for (const m of html.matchAll(/<article class="card twitch-card">([\s\S]*?)<\/article>/g)) {
    const a = m[1];
    const game = clean((a.match(/class="store-name">([^<]*)</) || [])[1]);
    const title = clean((a.match(/<h3>([\s\S]*?)<\/h3>/) || [])[1]);
    const endsIso = (a.match(/data-ends="([^"]+)"/) || [])[1];
    if (endsIso && new Date(endsIso).getTime() < now) continue; // already ended
    const badges = [...a.matchAll(/<span class="badge">([^<]*)<\/span>/g)].map((x) => clean(x[1]));
    if (!game && !title) continue;
    items.push({
      key: `twitch:${game}|${title}`,
      title: title && title !== game ? `${game} – ${title}` : game || title,
      meta: ["Twitch Drops", ...badges, endsIso ? `ends ${fmtDate(endsIso)}` : ""].filter(Boolean).join(" · "),
    });
  }
  const loot = [];
  const gridStart = html.indexOf('id="free-grid"');
  if (gridStart > 0) {
    for (const m of html.slice(gridStart).matchAll(/<article class="card"[^>]*>([\s\S]*?)<\/article>/g)) {
      const a = m[1];
      const title = clean((a.match(/<h3>([\s\S]*?)<\/h3>/) || [])[1]);
      const badges = [...a.matchAll(/<span class="badge">([^<]*)<\/span>/g)].map((x) => clean(x[1]));
      if (title) loot.push({ title, meta: ["Free loot", ...badges].join(" · ") });
    }
  }
  return {
    theme: "drops",
    title: `Active Twitch Drops & Free In-Game Loot – ${dateLabel(new Date())}`,
    intro: "Active Twitch Drops campaigns and free in-game loot giveaways you can claim right now. Link your game account, watch a drops-enabled stream, and pick up free skins, DLC and cosmetics. Tracked live on LootDrop.",
    listHeading: "Active Twitch Drops campaigns",
    items,
    next: loot.slice(0, 6),
    nextHeading: "Free in-game loot & DLC giveaways",
    hubs: [
      { path: "/drops", label: "All active Twitch Drops & free loot" },
      { path: "/free-games", label: "Free games today" },
      { path: "/codes", label: "Redeem codes" },
      { path: "/videos", label: "Gaming trailers" },
    ],
    cta: "See every active Twitch Drops campaign and loot giveaway on LootDrop:",
    max: 12,
  };
}

export async function buildTheme(theme, now = new Date()) {
  if (theme === "free") return buildFree(now);
  if (theme === "deals") return buildDeals();
  if (theme === "codes") return buildCodes();
  if (theme === "drops") return buildDrops();
  throw new Error(`unknown theme ${theme}`);
}

// ---------------------------------------------------------------- selection

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Prefer items not used in the last posts of this theme; reshuffle repeats when all were used. */
export function pickItems(roundup, state) {
  const recent = new Set();
  for (const p of state.posts.filter((p) => p.theme === roundup.theme).slice(-6)) for (const k of p.keys || []) recent.add(k);
  const fresh = roundup.items.filter((it) => !recent.has(it.key));
  const used = roundup.items.filter((it) => recent.has(it.key));
  // Deals are already sorted by rating; keep order but rotate fresh first. Others: light shuffle of fresh for variety.
  let freshOrdered = roundup.theme === "deals" || roundup.theme === "codes" ? fresh : shuffle(fresh);
  // Free-games roundup: full games before DLC / gift packs (stable).
  if (roundup.theme === "free") freshOrdered = [...freshOrdered.filter((it) => !it.dlc), ...freshOrdered.filter((it) => it.dlc)];
  const picked = [...freshOrdered, ...shuffle(used)].slice(0, roundup.max);
  return { picked, fresh: fresh.length, repeated: Math.max(0, picked.length - freshOrdered.length) };
}

/** Keep only hubs/items whose lootdrop.web.id page returns HTTP 200. */
export async function verifyLootdropLinks(roundup, picked) {
  const cache = new Map();
  const ok = async (path) => {
    if (!cache.has(path)) {
      let good = false;
      try {
        const r = await fetch(new URL(path, ORIGIN), { headers: { "user-agent": UA }, redirect: "follow" });
        good = r.status === 200 && new URL(r.url).hostname === "lootdrop.web.id";
      } catch {}
      cache.set(path, good);
    }
    return cache.get(path);
  };
  const paths = await sitemapPaths().catch(() => null);
  const inSitemap = (p) => !paths || paths.size === 0 || paths.has(p.replace(/\/$/, "") || "/");
  const hubs = [];
  for (const h of roundup.hubs) if (inSitemap(h.path) && (await ok(h.path))) hubs.push(h);
  const items = [];
  for (const it of picked) {
    if (!it.path) {
      items.push(it);
      continue;
    }
    if (inSitemap(it.path) && (await ok(it.path))) items.push(it);
    else console.log(`  drop dead link ${it.path}`);
  }
  const homeOk = await ok("/");
  return { hubs, items, homeOk, checked: cache.size };
}

// ---------------------------------------------------------------- rendering

const MIN_ITEMS = { free: 3, deals: 3, codes: 2, drops: 3 };
export const minItems = (theme) => MIN_ITEMS[theme] ?? 3;

function itemLine(it) {
  return it.meta ? `${it.title} — ${it.meta}` : it.title;
}

/** Telegraph Node tree. */
export function renderTelegraph(roundup, picked, hubs, source, previous = []) {
  const link = (path, label) => ({ tag: "a", attrs: { href: utm(path, source) }, children: [label] });
  const nodes = [];
  nodes.push({ tag: "p", children: [roundup.intro] });
  nodes.push({ tag: "p", children: [{ tag: "b", children: [roundup.cta + " "] }, link("/", "lootdrop.web.id")] });
  nodes.push({ tag: "h3", children: [roundup.listHeading] });
  if (roundup.theme === "codes") {
    for (const it of picked) {
      nodes.push({ tag: "h4", children: [link(it.path, it.title), it.meta ? ` (${it.meta})` : ""] });
      if (it.codes?.length) {
        nodes.push({
          tag: "ul",
          children: it.codes.map((c) => ({
            tag: "li",
            children: [{ tag: "code", children: [c.code] }, c.isNew ? " (NEW)" : "", c.reward ? ` — ${c.reward}` : ""],
          })),
        });
      }
    }
  } else {
    nodes.push({
      tag: "ul",
      children: picked.map((it) => ({
        tag: "li",
        children: it.path ? [link(it.path, it.title), it.meta ? ` — ${it.meta}` : ""] : [itemLine(it)],
      })),
    });
  }
  if (roundup.next?.length) {
    nodes.push({ tag: "h3", children: [roundup.nextHeading] });
    nodes.push({ tag: "ul", children: roundup.next.map((n) => ({ tag: "li", children: [itemLine(n)] })) });
  }
  if (hubs.length) {
    nodes.push({ tag: "h3", children: ["More on LootDrop"] });
    nodes.push({ tag: "ul", children: hubs.map((h) => ({ tag: "li", children: [link(h.path, h.label)] })) });
  }
  if (previous.length) {
    nodes.push({ tag: "h3", children: ["Previous LootDrop roundups"] });
    nodes.push({ tag: "ul", children: previous.map((p) => ({ tag: "li", children: [{ tag: "a", attrs: { href: p.url }, children: [p.title || p.url] }] })) });
  }
  nodes.push({ tag: "p", children: [{ tag: "b", children: ["👉 "] }, link("/", "Visit LootDrop for free games, deals, redeem codes and Twitch Drops")] });
  nodes.push({ tag: "p", children: ["LootDrop is an independent gaming deals tracker. Offers and codes can expire at any time; always confirm on the official store or game page."] });
  return nodes;
}

const mdEscape = (s) => String(s).replace(/([\[\]])/g, "\\$1");

/** Rentry Markdown. */
export function renderMarkdown(roundup, picked, hubs, source, previous = []) {
  const link = (path, label) => `[${mdEscape(label)}](${utm(path, source)})`;
  const L = [];
  L.push(`# ${roundup.title}`, "");
  L.push(roundup.intro, "");
  L.push(`**${roundup.cta}** ${link("/", "lootdrop.web.id")}`, "");
  L.push(`## ${roundup.listHeading}`, "");
  if (roundup.theme === "codes") {
    for (const it of picked) {
      L.push(`### ${link(it.path, it.title)}${it.meta ? ` (${it.meta})` : ""}`);
      for (const c of it.codes || []) L.push(`- \`${c.code}\`${c.isNew ? " (NEW)" : ""}${c.reward ? ` — ${c.reward}` : ""}`);
      L.push("");
    }
  } else {
    for (const it of picked) L.push(it.path ? `- ${link(it.path, it.title)}${it.meta ? ` — ${it.meta}` : ""}` : `- ${itemLine(it)}`);
    L.push("");
  }
  if (roundup.next?.length) {
    L.push(`## ${roundup.nextHeading}`, "");
    for (const n of roundup.next) L.push(`- ${itemLine(n)}`);
    L.push("");
  }
  if (hubs.length) {
    L.push("## More on LootDrop", "");
    for (const h of hubs) L.push(`- ${link(h.path, h.label)}`);
    L.push("");
  }
  if (previous.length) {
    L.push("## Previous LootDrop roundups", "");
    for (const p of previous) L.push(`- [${mdEscape(p.title || p.url)}](${p.url})`);
    L.push("");
  }
  L.push(`**👉 ${link("/", "Visit LootDrop for free games, deals, redeem codes and Twitch Drops")}**`, "");
  L.push("LootDrop is an independent gaming deals tracker. Offers and codes can expire at any time; always confirm on the official store or game page.", "");
  return L.join("\n");
}

/** Guard: LootDrop posts must stay gaming-only and only link lootdrop.web.id (+ own previous posts). */
export function assertClean(text, allowedHosts) {
  const bad = /\b(porn|xxx|bokep|hentai|nsfw|onlyfans)\b/i.exec(text);
  if (bad) throw new Error(`content guard: unexpected term "${bad[1]}"`);
  for (const m of String(text).matchAll(/https?:\/\/([^\s"'<>)\]]+)/g)) {
    const host = m[1].split(/[\/?#]/)[0].toLowerCase();
    if (!allowedHosts.includes(host)) throw new Error(`content guard: unexpected link host ${host}`);
  }
}

export function recordPost(state, entry) {
  state.posts.push(entry);
  if (state.posts.length > 200) state.posts = state.posts.slice(-200);
  state.runs += 1;
}
