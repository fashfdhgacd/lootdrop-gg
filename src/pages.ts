import { GAMES, LAST_CHECKED, type GameCodes, type CodeEntry } from "./data/codes";
import { EMOJI_PUZZLES } from "./data/emoji";
import { TRIVIA } from "./data/trivia";
import { adSlot, adScripts } from "./config/ads";
import type { FreeGame, FreeGamesResult } from "./free-games";
import { GENRES } from "./content-store";

export const SITE = "LootDrop";
export const SITE_ORIGIN = "https://lootdrop.web.id";

export function esc(s: unknown): string {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

function jsonLd(data: unknown): string {
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;
}

interface LayoutOpts {
  title: string;
  description: string;
  path: string;
  origin: string;
  active: "free" | "android" | "deals" | "codes" | "games" | "news" | "daily" | "";
  body: string;
  ld?: unknown[];
  noindex?: boolean;
}

export function layout(o: LayoutOpts): string {
  const canonical = o.origin + o.path;
  const nav = (href: string, key: string, label: string) =>
    `<a href="${href}"${o.active === key ? ' class="on" aria-current="page"' : ""}>${label}</a>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.description)}">
<link rel="canonical" href="${esc(canonical)}">
${o.noindex ? '<meta name="robots" content="noindex">' : '<meta name="robots" content="index,follow,max-image-preview:large">'}
<meta name="theme-color" content="#0d1117">
<meta name="monetag" content="75c70af7d84f312a85eb1d63fa85e34d">
<meta property="og:site_name" content="LootDrop">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(o.description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta name="twitter:card" content="summary">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="LootDrop RSS Feed" href="/rss.xml">
<link rel="stylesheet" href="/assets/app.css">
${(o.ld ?? []).map(jsonLd).join("\n")}
${adScripts()}
</head>
<body>
<header class="top"><div class="wrap top-in">
<a class="logo" href="/" aria-label="LootDrop home"><span class="logo-mark">L</span><span>Loot<b>Drop</b></span></a>
<nav class="nav" aria-label="Main">${nav("/free-games", "free", "Free Games")}${nav("/android", "android", "Android")}${nav("/deals", "deals", "Deals")}${nav("/codes", "codes", "Codes")}${nav("/recommendations", "games", "Games")}${nav("/news", "news", "News")}${nav("/daily", "daily", "Daily")}</nav>
<div class="top-right"><span class="live"><i></i>Live feed</span></div>
</div></header>
<main class="wrap">
${o.body}
</main>
<footer><div class="wrap foot">
<div>© ${new Date().getUTCFullYear()} LootDrop · Free games, redeem codes and daily gamer challenges.<br>Game names and artwork belong to their owners. LootDrop links to official stores only.</div>
<nav aria-label="Footer"><a href="/free-games">Free Games</a><a href="/android">Android</a><a href="/deals">Deals</a><a href="/codes">Codes</a><a href="/recommendations">Games</a><a href="/news">News</a><a href="/daily">Daily</a><a href="/rss.xml">RSS</a><a href="/sitemap.xml">Sitemap</a></nav>
</div></footer>
<script src="/assets/app.js" defer></script>
</body>
</html>`;
}

export function alertsCta(): string {
  return `<section class="alerts" aria-labelledby="alerts-title">
<div><h2 id="alerts-title">Get Free Game Alerts</h2><p>Be first to know when a new 100%-off game or redeem code drops. Telegram channel and Web Push alerts are coming soon.</p></div>
<form id="alert-form"><input type="email" name="email" placeholder="Email for alerts (optional)" aria-label="Email for alerts" autocomplete="email"><button class="btn btn-blue" type="submit">Notify me</button><p class="msg hidden" id="alert-msg" role="status"></p></form>
</section>`;
}

export function fmtDate(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function platformTokens(g: FreeGame): string {
  return [g.store, ...g.platforms].join(" ").toLowerCase();
}

export function gameCard(g: FreeGame): string {
  const badges = Array.from(new Set(g.platforms.filter((p) => !/drm-free/i.test(p)))).slice(0, 3);
  const ends = g.endDate
    ? `<span class="ends" data-ends="${esc(g.endDate)}" title="Ends ${esc(fmtDate(g.endDate))}">Ends ${esc(fmtDate(g.endDate))}</span>`
    : `<span class="ends">Limited time</span>`;
  return `<article class="card" data-stores="${esc(platformTokens(g))}">
<div class="thumb">${g.image ? `<img src="${esc(g.image)}" alt="${esc(g.title)} cover" loading="lazy" decoding="async" width="460" height="215">` : ""}<span class="store">${esc(g.store)}</span><span class="off">100% OFF</span></div>
<div class="card-body">
<h3>${esc(g.title)}</h3>
<div class="badges">${badges.map((b) => `<span class="badge">${esc(b)}</span>`).join("")}</div>
<div class="price-row"><div class="price">${g.worth ? `<s>${esc(g.worth)}</s>` : ""}<span class="free">FREE</span></div>${ends}</div>
<a class="btn btn-claim" href="${esc(g.url)}" target="_blank" rel="nofollow noopener">Claim Free</a>
</div></article>`;
}

export function freeGamesPage(data: FreeGamesResult, origin: string, path: string): string {
  const stores = ["Steam", "Epic Games", "GOG", "PC", "Mobile"];
  const count = (s: string) => data.games.filter((g) => platformTokens(g).includes(s.toLowerCase())).length;
  const chips = [`<button class="chip on" data-filter="all">All <small>${data.games.length}</small></button>`]
    .concat(stores.filter((s) => count(s) > 0).map((s) => `<button class="chip" data-filter="${esc(s.toLowerCase())}">${esc(s)} <small>${count(s)}</small></button>`))
    .join("");
  const updated = new Date(data.fetchedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC", hour12: false });
  const upcoming = data.upcoming.length
    ? `<section class="section"><div class="section-head"><h2>Coming next on Epic Games</h2></div><div class="upcoming">${data.upcoming
        .map((g) => `<div class="up-card">${g.image ? `<img src="${esc(g.image)}" alt="" loading="lazy">` : ""}<div><div class="k">Free next</div><h3>${esc(g.title)}</h3>${g.endDate ? `<span class="ends" data-ends="${esc(g.endDate)}" data-starts>${esc(fmtDate(g.endDate))}</span>` : ""}</div></div>`)
        .join("")}</div></section>`
    : "";
  const totalCodes = GAMES.reduce((n, g) => n + g.active.length, 0);
  const body = `
<div class="page-head"><div><h1>Free Games Today</h1><p class="sub">Every PC and mobile game that is 100% off right now on Steam, Epic Games, GOG and more. Updated automatically every 2 hours.</p></div>
<div class="meta">${data.games.length} free games · Updated ${esc(updated)} UTC${data.fallback ? " · saved list" : ""}</div></div>
${data.fallback ? '<div class="notice">Live sources are briefly unavailable, so this is the last saved list. It refreshes automatically.</div>' : ""}
${adSlot("top")}
<div class="hub-pills" aria-label="Platform hubs">
<a class="hub-pill on" href="/free-games">All Platforms</a>
<a class="hub-pill" href="/android">Android &amp; Mobile</a>
<a class="hub-pill" href="/free-games/steam">Steam</a>
<a class="hub-pill" href="/free-games/epic">Epic Games</a>
<a class="hub-pill" href="/free-games/pc">PC</a>
<a class="hub-pill" href="/free-games/console">Console</a>
</div>
<div class="filters" role="group" aria-label="Filter by platform">${chips}</div>
<div class="grid" id="free-grid">${data.games.map(gameCard).join("")}</div>
<p class="meta hidden" id="filter-empty">No free games on this platform right now.</p>
${upcoming}
${adSlot("infeed")}
<section class="section"><div class="section-head"><h2>Latest Redeem Codes</h2><a href="/codes">All codes →</a></div>
<div class="code-grid">${GAMES.slice(0, 5).map(gameTile).join("")}</div>
<p class="meta" style="margin-top:8px">${totalCodes} codes and reward links across ${GAMES.length} games.</p></section>
<section class="section"><div class="section-head"><h2>Daily Gamer Challenges</h2><a href="/daily">Play →</a></div>
${dailyCards()}</section>
${alertsCta()}`;
  return layout({
    title: path === "/" ? "LootDrop — Free Games Today, Redeem Codes & Daily Gamer Challenges" : "Free Games Today — 100% Off PC & Mobile Games | LootDrop",
    description: `${data.games.length} free games available today on Steam, Epic Games Store, GOG and more, plus redeem codes for popular games and daily mini-games.`,
    path,
    origin,
    active: "free",
    body,
    ld: [{
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: "Free games today",
      numberOfItems: data.games.length,
      itemListElement: data.games.slice(0, 20).map((g, i) => ({ "@type": "ListItem", position: i + 1, name: g.title, url: g.url })),
    }],
  });
}

export function gameTile(g: GameCodes): string {
  return `<a class="game-tile" href="/codes/${g.slug}"><span class="gicon" style="background:${g.accent}">${esc(g.short)}</span><span><h3>${esc(g.name)}</h3><span class="meta">${esc(g.platform)}</span></span><span class="count"><b>${g.active.length}</b><span>${g.kind === "link" ? "rewards" : "active"}</span></span></a>`;
}

export function checkedLabel(iso: string = LAST_CHECKED): string {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC", hour12: false }) + " UTC";
}

export function codesIndex(origin: string, games: GameCodes[] = GAMES, checkedAt: string = LAST_CHECKED): string {
  const total = games.reduce((n, g) => n + g.active.length, 0);
  const body = `
<div class="page-head"><div><h1>Redeem Codes</h1><p class="sub">Active codes and free reward links for popular games, with one-tap copy. Codes are collected from public community trackers and labelled honestly.</p></div>
<div class="meta">${total} active · Last checked ${esc(checkedLabel(checkedAt))}</div></div>
${adSlot("top")}
<div class="code-grid">${games.map(gameTile).join("")}</div>
<section class="section"><div class="side-box"><h2>How we label codes</h2><p><span class="tag community">Community-listed</span> means public code trackers listed the code as working on the date shown. LootDrop does not redeem codes itself, so a code can still fail if it expired, was already used, or is region-locked. We never publish made-up codes.</p></div></section>
${alertsCta()}`;
  return layout({
    title: "Redeem Codes for Roblox, Genshin, Star Rail, MLBB & More | LootDrop",
    description: "Active redeem codes and free reward links for Blox Fruits, Dress to Impress, Genshin Impact, Honkai: Star Rail, Wuthering Waves, ZZZ, Mobile Legends, Free Fire, Brawl Stars and Clash Royale.",
    path: "/codes",
    origin,
    active: "codes",
    body,
    ld: [{ "@context": "https://schema.org", "@type": "CollectionPage", name: "Redeem Codes", url: origin + "/codes" }],
  });
}

function codeRow(e: CodeEntry, kind: "code" | "link", expired = false): string {
  const value = e.link ?? e.code;
  const shown = kind === "link" ? e.reward : e.code;
  return `<tr>
<td>${kind === "link" ? `<span class="code-text">${esc(shown)}</span>` : `<code>${esc(e.code)}</code>`}${e.isNew && !expired ? ' <span class="tag new">NEW</span>' : ""}</td>
<td class="reward">${kind === "link" ? "Official claim link" : esc(e.reward)}${e.note ? `<span class="note">${esc(e.note)}</span>` : ""}</td>
<td>${expired ? '<span class="tag">Expired</span>' : '<span class="tag community">Community-listed</span>'}</td>
<td style="text-align:right;white-space:nowrap">${expired ? "" : `<button class="copy" data-copy="${esc(value)}">Copy</button>`}${kind === "link" && !expired ? ` <a class="claim-link" href="${esc(e.link)}" target="_blank" rel="nofollow noopener">Claim</a>` : ""}</td>
</tr>`;
}

export function codesGamePage(g: GameCodes, origin: string, allGames: GameCodes[] = GAMES, checkedAt: string = LAST_CHECKED): string {
  const path = `/codes/${g.slug}`;
  const noun = g.kind === "link" ? "reward links" : "codes";
  const faq = [
    { q: `How many ${g.name} ${noun} are active?`, a: `${g.active.length} ${g.name} ${noun} were listed as active by community trackers when we last checked on ${checkedLabel(checkedAt)}.` },
    { q: `Why is my ${g.name} code not working?`, a: "Usually the code expired, was already redeemed on your account, is limited to another region, or was typed differently. Copying the code avoids typos." },
  ];
  const others = allGames.filter((x) => x.slug !== g.slug).slice(0, 4);
  const body = `
<div class="crumb"><a href="/codes">Redeem Codes</a> › ${esc(g.name)}</div>
<div class="game-hero"><span class="gicon" style="background:${g.accent}">${esc(g.short)}</span><div><h1>${esc(g.name)} ${g.kind === "link" ? "Free Rewards" : "Codes"}</h1><p class="sub">${esc(g.blurb)}</p></div></div>
<div class="status-line"><span><b>${g.active.length}</b> active ${noun}</span><span>·</span><span>Last checked ${esc(checkedLabel(checkedAt))}</span><span>·</span><span class="tag community">Community-listed</span></div>
${adSlot("top")}
<div class="two-col">
<div>
<section class="section" style="padding-top:8px"><div class="section-head"><h2>Active ${g.kind === "link" ? "Rewards" : "Codes"}</h2></div>
<div class="table-wrap"><table class="codes"><thead><tr><th>${g.kind === "link" ? "Reward" : "Code"}</th><th>${g.kind === "link" ? "Type" : "Reward"}</th><th>Status</th><th></th></tr></thead>
<tbody>${g.active.map((e) => codeRow(e, g.kind)).join("")}</tbody></table></div>
<p class="meta" style="margin-top:8px">${esc(g.sourceNote)}</p></section>
${g.expired.length ? `<section class="section"><div class="section-head"><h2>Expired Codes</h2></div><div class="table-wrap"><table class="codes expired"><tbody>${g.expired.map((e) => codeRow(e, g.kind, true)).join("")}</tbody></table></div></section>` : ""}
${adSlot("infeed")}
<section class="section"><div class="section-head"><h2>FAQ</h2></div>${faq.map((f) => `<details class="faq"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("")}</section>
</div>
<aside>
<div class="side-box"><h2>How to Redeem</h2><ol>${g.howTo.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>${g.redeemUrl ? `<p style="margin-top:10px"><a class="btn btn-ghost" href="${esc(g.redeemUrl)}" target="_blank" rel="nofollow noopener">${esc(g.redeemLabel ?? "Official page")} ↗</a></p>` : ""}</div>
<div class="side-box"><h2>More Codes</h2>${others.map((o) => `<p style="margin:6px 0"><a href="/codes/${o.slug}">${esc(o.name)} codes</a> <span class="meta">· ${o.active.length} active</span></p>`).join("")}</div>
</aside>
</div>
${alertsCta()}`;
  return layout({
    title: `${g.name} ${g.kind === "link" ? "Free Rewards & Claim Links" : "Codes"} (December 2026) — ${g.active.length} Active | LootDrop`,
    description: `${g.active.length} active ${g.name} ${noun} with one-tap copy, expired list and how to redeem. Last checked ${checkedLabel(checkedAt)}.`,
    path,
    origin,
    active: "codes",
    body,
    ld: [
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Redeem Codes", item: origin + "/codes" },
          { "@type": "ListItem", position: 2, name: g.name, item: origin + path },
        ],
      },
      { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
    ],
  });
}

export function dailyCards(): string {
  return `<div class="daily-grid">
<a class="daily-card" href="/daily/emoji"><span class="ico">🎮</span><h3>Emoji Game Guesser</h3><p>Guess the video game from emoji clues. New puzzle every day at 00:00 UTC, plus unlimited practice.</p><span class="go">Play today's puzzle →</span></a>
<a class="daily-card" href="/daily/reaction"><span class="ico">⚡</span><h3>Pro Reaction Speed Test</h3><p>Five rounds of red-to-green reaction timing. Get your average in ms and your pro rank.</p><span class="go">Test your reflexes →</span></a>
<a class="daily-card" href="/daily/trivia"><span class="ico">🧠</span><h3>Daily Gaming Trivia</h3><p>Five gaming questions a day with instant explanations. Keep your streak alive.</p><span class="go">Take today's quiz →</span></a>
</div>`;
}

export function dailyIndex(origin: string): string {
  const body = `
<div class="page-head"><div><h1>Daily Gamer Challenges</h1><p class="sub">Three quick games that reset every day at 00:00 UTC. Build a streak and share your result card with friends.</p></div></div>
<div class="stats" style="margin-bottom:14px"><span class="stat">Emoji streak<b data-streak="emoji">0</b></span><span class="stat">Reaction streak<b data-streak="reaction">0</b></span><span class="stat">Trivia streak<b data-streak="trivia">0</b></span></div>
${dailyCards()}
${adSlot("infeed")}
${alertsCta()}`;
  return layout({
    title: "Daily Gamer Challenges — Emoji Guesser, Reaction Test & Trivia | LootDrop",
    description: "Play free daily gaming mini-games: guess the game from emojis, test your reaction speed in ms, and answer daily gaming trivia. Track streaks and share results.",
    path: "/daily",
    origin,
    active: "daily",
    body,
  });
}

function safeJson(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function emojiPage(origin: string): string {
  const body = `
<div class="play" id="emoji-game">
<div class="crumb"><a href="/daily">Daily Games</a> › Emoji Game Guesser</div>
<div class="play-head"><div><h1>Emoji Game Guesser</h1><p class="meta" id="emoji-label">Daily puzzle</p></div>
<div class="mode"><button data-mode="daily" class="on">Daily</button><button data-mode="practice">Practice</button></div></div>
<div class="stats" style="margin-bottom:10px"><span class="stat">🔥 Streak<b data-streak="emoji">0</b></span><span class="stat">Puzzles<b>${EMOJI_PUZZLES.length}</b></span></div>
<div class="board">
<div class="emoji-stage" id="emoji-stage" aria-live="polite"></div>
<div class="hints" id="emoji-hints"></div>
<form class="guess-row" id="emoji-form" autocomplete="off"><input id="emoji-input" name="guess" placeholder="Type the game name…" aria-label="Your guess" maxlength="60"><button class="btn btn-blue" type="submit">Guess</button></form>
<div class="tries" id="emoji-tries" aria-hidden="true"></div>
<div class="feedback" id="emoji-feedback" role="status"></div>
<ul class="guess-log" id="emoji-log"></ul>
<div style="text-align:center;margin-top:8px"><button class="btn btn-ghost hidden" id="emoji-skip" type="button">Skip to another</button></div>
<div class="result-box hidden" id="emoji-result"></div>
</div>
<p class="meta" style="margin-top:10px">6 guesses. Each wrong guess unlocks a hint: release decade, genre, then platform.</p>
</div>
<script type="application/json" id="emoji-data">${safeJson(EMOJI_PUZZLES)}</script>`;
  return layout({
    title: "Emoji Game Guesser — Daily Video Game Emoji Puzzle | LootDrop",
    description: "Guess the video game from emoji clues. A new daily puzzle every day plus practice mode, hints and a shareable result.",
    path: "/daily/emoji",
    origin,
    active: "daily",
    body,
  });
}

export function reactionPage(origin: string): string {
  const body = `
<div class="play" id="reaction-game">
<div class="crumb"><a href="/daily">Daily Games</a> › Reaction Test</div>
<div class="play-head"><div><h1>Pro Reaction Speed Test</h1><p class="meta">5 rounds · tap when red turns green</p></div></div>
<div class="stats" style="margin-bottom:10px"><span class="stat">🔥 Streak<b data-streak="reaction">0</b></span><span class="stat">Personal best<b id="react-pb">—</b></span></div>
<div class="board">
<button class="react idle" id="react-pad" type="button" aria-label="Reaction test pad"></button>
<div class="rounds" id="react-rounds"></div>
<div class="result-box hidden" id="react-result"></div>
</div>
<p class="meta" style="margin-top:10px">Ranks by average: Radiant &lt;180 ms · Immortal &lt;220 ms · Diamond &lt;260 ms · Gold &lt;320 ms · Silver 320 ms+.</p>
</div>`;
  return layout({
    title: "Reaction Speed Test — Measure Your Reflexes in ms | LootDrop",
    description: "Free 5-round reaction time test for gamers. Get your average in milliseconds, a pro rank from Radiant to Silver, your personal best and a shareable score card.",
    path: "/daily/reaction",
    origin,
    active: "daily",
    body,
  });
}

export function triviaPage(origin: string): string {
  const body = `
<div class="play" id="trivia-game">
<div class="crumb"><a href="/daily">Daily Games</a> › Gaming Trivia</div>
<div class="play-head"><div><h1>Daily Gaming Trivia</h1><p class="meta" id="trivia-label">Daily trivia</p></div>
<div class="mode"><button data-mode="daily" class="on">Daily</button><button data-mode="practice">Practice</button></div></div>
<div class="stats" style="margin-bottom:10px"><span class="stat">🔥 Streak<b data-streak="trivia">0</b></span><span class="stat">Questions<b>${TRIVIA.length}</b></span></div>
<div class="board">
<div id="trivia-play">
<div class="progress" id="trivia-progress" aria-hidden="true"></div>
<p class="q-text" id="trivia-q"></p>
<div class="options" id="trivia-options"></div>
<div class="explain hidden" id="trivia-explain"></div>
<div style="margin-top:12px;text-align:right"><button class="btn btn-blue hidden" id="trivia-next">Next question</button></div>
</div>
<div class="result-box hidden" id="trivia-result" style="border-top:0;margin-top:0;padding-top:0"></div>
</div>
</div>
<script type="application/json" id="trivia-data">${safeJson(TRIVIA)}</script>`;
  return layout({
    title: "Daily Gaming Trivia — 5 New Questions Every Day | LootDrop",
    description: "Test your gaming knowledge with five new trivia questions every day, instant explanations, streaks and a shareable result.",
    path: "/daily/trivia",
    origin,
    active: "daily",
    body,
  });
}

export function notFound(origin: string): string {
  return layout({
    title: "Page not found | LootDrop",
    description: "This page does not exist.",
    path: "/404",
    origin,
    active: "",
    noindex: true,
    body: `<div class="page-head"><div><h1>Page not found</h1><p class="sub">Try <a href="/">Free Games</a>, <a href="/codes">Redeem Codes</a> or <a href="/daily">Daily Games</a>.</p></div></div>`,
  });
}

export function sitemap(origin: string): string {
  const paths = [
    "/",
    "/free-games",
    "/android",
    "/free-games/steam",
    "/free-games/epic",
    "/free-games/pc",
    "/free-games/console",
    "/deals",
    "/recommendations",
    ...GENRES.map((g) => `/games/${g.slug}`),
    "/codes",
    ...GAMES.map((g) => `/codes/${g.slug}`),
    "/news",
    "/daily",
    "/daily/emoji",
    "/daily/reaction",
    "/daily/trivia",
  ];
  const today = new Date().toISOString().slice(0, 10);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths
    .map((p) => `  <url><loc>${origin}${p}</loc><lastmod>${today}</lastmod><changefreq>${p.startsWith("/daily") ? "daily" : "hourly"}</changefreq><priority>${p === "/" ? "1.0" : ["/free-games", "/android", "/deals", "/codes", "/recommendations", "/news"].includes(p) ? "0.9" : "0.8"}</priority></url>`)
    .join("\n")}\n</urlset>\n`;
}

export function robots(origin: string): string {
  return `User-agent: *\nAllow: /\nDisallow: /pemilik\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`;
}

export const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#1f6feb"/><path d="M10 8h5v11h8v5H10z" fill="#fff"/><circle cx="23" cy="10" r="3" fill="#4ade80"/></svg>`;
