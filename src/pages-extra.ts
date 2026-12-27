// Additional server-automated portal pages: Homepage, Platform Hubs (/android, /free-games/*),
// Big Deals (/deals), Recommendations & Genres (/recommendations, /games/:genre), Gaming News (/news), and RSS 2.0 (/rss.xml).
import { adSlot } from "./config/ads";
import { filterFreeGamesByHub, type FreeGamesResult, type PlatformHub } from "./free-games";
import {
  GENRES,
  getActiveFilterHubs,
  type DealItem,
  type DealsResult,
  type GenreDef,
  type LiveCodesResult,
  type NewsItem,
  type NewsResult,
  type RecommendedGame,
  type RecommendationsResult,
} from "./content-store";
import { alertsCta, dailyCards, displayTitle, esc, fmtDate, freeGameFilterChips, platformTokens, gameCard, gameTile, imgTag, layout, sortFreeGames } from "./pages";


/** Normalized game title key so the same game sold by several stores collapses to one card. */
export function dealTitleKey(title: string): string {
  return String(title ?? "")
    .toLowerCase()
    .replace(/['’™®©]/g, "")
    .replace(/[^a-z0-9]+/g, "")
    || "game";
}

const dealPrice = (d: DealItem) => Number(String(d.salePrice).replace(/[^0-9.]/g, "")) || 9999;

/**
 * One card per unique game title. Keeps the cheapest offer; ties go to the bigger discount.
 * Other store offers are preserved on the kept deal (for the /deal/:slug price comparison).
 */
export function dedupeDealsByTitle(deals: DealItem[]): DealItem[] {
  const best = new Map<string, DealItem>();
  const order: string[] = [];
  for (const d of deals) {
    const k = dealTitleKey(d.title);
    const prev = best.get(k);
    if (!prev) { best.set(k, d); order.push(k); continue; }
    const better = dealPrice(d) < dealPrice(prev) || (dealPrice(d) === dealPrice(prev) && d.savingsPct > prev.savingsPct);
    const keep = better ? d : prev;
    const drop = better ? prev : d;
    const others = [...(keep.otherStores || [])];
    const candidates = [
      { storeName: drop.storeName, storeId: drop.storeId, salePrice: drop.salePrice, normalPrice: drop.normalPrice, savingsPct: drop.savingsPct, dealUrl: drop.dealUrl },
      ...(drop.otherStores || []),
    ];
    for (const o of candidates) {
      if (o.storeId !== keep.storeId && !others.some((x) => x.storeId === o.storeId)) others.push(o);
    }
    best.set(k, { ...keep, otherStores: others.slice(0, 6) });
  }
  return order.map((k) => best.get(k)!);
}

function utcStamp(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC", hour12: false,
  }) + " UTC";
}

export function dealCard(d: DealItem): string {
  const score = d.steamRatingPercent
    ? `<span class="rating-pill">★ ${d.steamRatingPercent}% ${esc(d.steamRatingText || "Steam")}</span>`
    : d.metacriticScore
      ? `<span class="rating-pill">MC ${d.metacriticScore}</span>`
      : "";
  const detailHref = d.slug ? `/deal/${esc(d.slug)}` : esc(d.dealUrl);
  const titleHtml = d.slug
    ? `<a class="card-title-link" href="${detailHref}">${esc(displayTitle(d.title))}</a>`
    : esc(displayTitle(d.title));
  const thumbInner = `${imgTag(d.thumb, `${displayTitle(d.title)} deal`, 'loading="lazy" decoding="async" width="460" height="215"', d.thumbFallback || "")}<span class="off-deal">-${d.savingsPct}%</span>`;
  return `<article class="card" data-group="${esc(d.storeName.toLowerCase())}">` +
    `<div class="thumb">${d.slug ? `<a href="${detailHref}" aria-label="${esc(displayTitle(d.title))} deal details">${thumbInner}</a>` : thumbInner}</div>` +
    `<div class="card-body">` +
    `<div class="store-line"><span class="store-name">${esc(d.storeName)}</span>${d.slug ? `<a class="ends" href="${detailHref}">Details →</a>` : ""}</div>` +
    `<h3>${titleHtml}</h3>` +
    `${score ? `<div class="badges"><span class="badge">${score}</span></div>` : ""}` +
    `<div class="price-row"><div class="price"><s>${esc(d.normalPrice)}</s><span class="free">${esc(d.salePrice)}</span></div><span class="ends">Save ${d.savingsPct}%</span></div>` +
    `<a class="btn btn-claim" href="${esc(d.dealUrl)}" target="_blank" rel="nofollow noopener">Get Deal</a>` +
    `</div></article>`;
}

function recCard(g: RecommendedGame): string {
  return `<article class="card" data-group="${esc((g.platform + " " + g.genre).toLowerCase())}">` +
    `<div class="thumb">${imgTag(g.thumbnail, `${displayTitle(g.title)} cover`, 'loading="lazy" decoding="async" width="365" height="206"')}</div>` +
    `<div class="card-body">` +
    `<div class="store-line"><span class="store-name">${esc(g.genre)}</span><span class="f2p">Free to play</span></div>` +
    `<h3>${esc(displayTitle(g.title))}</h3>` +
    `<p class="rec-desc">${esc(g.description)}</p>` +
    `<div class="badges"><span class="badge">${esc(g.platform)}</span>${g.publisher ? `<span class="badge">${esc(g.publisher)}</span>` : ""}</div>` +
    `<a class="btn btn-claim" href="${esc(g.url)}" target="_blank" rel="nofollow noopener">Play Free</a>` +
    `</div></article>`;
}

function newsCard(n: NewsItem): string {
  const dateStr = fmtDate(n.pubDate);
  return `<article class="news-card" data-group="${esc(n.source.toLowerCase())}">` +
    `${n.image ? `<div class="news-thumb">${imgTag(n.image, n.title)}</div>` : ""}` +
    `<div class="news-body">` +
    `<div class="news-meta"><span class="news-src">${esc(n.source)}</span><span>${esc(dateStr)}</span></div>` +
    `<h3><a class="claim-link" href="${esc(n.link)}" target="_blank" rel="nofollow noopener">${esc(n.title)}</a></h3>` +
    `${n.excerpt ? `<p>${esc(n.excerpt)}</p>` : ""}` +
    `</div></article>`;
}

export function homePage(
  fg: FreeGamesResult,
  deals: DealsResult,
  recs: RecommendationsResult,
  codes: LiveCodesResult,
  news: NewsResult,
  origin: string
): string {
  const games = sortFreeGames(fg.games);
  const androidGames = sortFreeGames(filterFreeGamesByHub(fg.games, "android"));
  const shown = games.slice(0, 8);
  const steamPick = games.find((g) => /steam/.test(platformTokens(g)));
  if (steamPick && !shown.some((g) => /steam/.test(platformTokens(g)))) shown[shown.length - 1] = steamPick;
  const totalCodes = codes.games.reduce((n, g) => n + g.active.length, 0);
  const uniqueDeals = dedupeDealsByTitle(deals.deals);
  const topDeals = uniqueDeals.slice(0, 8);
  const topRecs = recs.games.slice(0, 8);
  const topNews = news.items.slice(0, 6);
  const sections: string[] = [
    `<div class="page-head"><div><h1>Grab today's 100%-off games before they expire</h1><p class="sub">Official Steam, Epic, and mobile freebies, 70-95% PC deals, and active redeem codes. Synced every 2 hours, official stores only.</p></div><div class="meta">Updated ${esc(utcStamp(fg.fetchedAt))}</div></div>`,
    `<div class="hero-stats"><a class="hero-stat" href="/free-games"><b>${fg.games.length}</b> Free Games</a><a class="hero-stat" href="/android"><b>${androidGames.length}</b> Android &amp; Mobile</a><a class="hero-stat" href="/deals"><b>${deals.deals.length}</b> Big Deals</a><a class="hero-stat" href="/codes"><b>${totalCodes}</b> Active Codes</a><a class="hero-stat" href="/recommendations"><b>${recs.games.length}</b> Free-to-Play Picks</a><a class="hero-stat" href="/drops"><b>Live</b> Loot &amp; Drops</a><a class="hero-stat" href="/trending-free"><b>Live</b> Steam Charts</a></div>`,
    adSlot("top"),
    `<section class="section"><div class="section-head"><h2>Free Games Today</h2><a class="view-all" href="/free-games">All ${fg.games.length} free games →</a></div><p class="section-intro">Claim and keep these 100%-off Epic and Steam drops before the timer runs out.</p><nav class="hub-pills" aria-label="Platform hubs"><a class="hub-pill" href="/free-games/steam">Steam</a><a class="hub-pill" href="/free-games/epic">Epic Games</a><a class="hub-pill" href="/free-games/epic-next">Epic Countdown</a><a class="hub-pill" href="/android">Android &amp; Mobile</a><a class="hub-pill" href="/drops">Loot &amp; Drops</a><a class="hub-pill" href="/steam-sale-countdown">Steam Sale</a><a class="hub-pill" href="/videos">Trailers</a></nav><div class="filters" role="group" aria-label="Filter by platform">${freeGameFilterChips(shown)}</div><div class="grid" id="free-grid">${shown.map(gameCard).join("")}</div><p class="meta hidden" id="filter-empty">No free games on this platform right now.</p></section>`,
  ];
  if (androidGames.length) {
    sections.push(`<section class="section"><div class="section-head"><h2>Android &amp; Mobile Freebies</h2><a class="view-all" href="/android">All Android picks →</a></div><div class="grid">${androidGames.slice(0, 4).map(gameCard).join("")}</div></section>`);
  }
  if (topDeals.length) {
    sections.push(`<section class="section"><div class="section-head"><h2>Big PC &amp; Steam Deals (Up to 95% Off)</h2><a class="view-all" href="/deals">All ${uniqueDeals.length} deals →</a></div><div class="grid">${topDeals.map(dealCard).join("")}</div></section>`);
  }
  sections.push(adSlot("infeed"));
  sections.push(`<section class="section"><div class="section-head"><h2>Trending Redeem Codes</h2><a class="view-all" href="/codes">All ${codes.games.length} games →</a></div><p class="section-intro">Tap a game to copy active reward codes in one click. Synced every 2 hours.</p><div class="code-grid">${codes.games.slice(0, 6).map(gameTile).join("")}</div><p class="meta" style="margin-top:8px">${totalCodes} active codes and reward links · Auto-synced every 2 hours.</p></section>`);
  if (topRecs.length) {
    sections.push(`<section class="section"><div class="section-head"><h2>Top Free-to-Play Recommendations</h2><a class="view-all" href="/recommendations">Browse all ${recs.games.length} games →</a></div><div class="hub-pills">${GENRES.map((g) => `<a class="hub-pill" href="/games/${g.slug}">${esc(g.name)}</a>`).join("")}</div><div class="grid">${topRecs.map(recCard).join("")}</div></section>`);
  }
  if (topNews.length) {
    sections.push(`<section class="section"><div class="section-head"><h2>Latest Gaming News &amp; Updates</h2><a class="view-all" href="/news">All ${news.items.length} headlines →</a></div><div class="news-grid">${topNews.map(newsCard).join("")}</div></section>`);
  }
  sections.push(`<section class="section"><div class="section-head"><h2>Daily Gamer Challenges</h2><a class="view-all" href="/daily">Play all →</a></div><p class="section-intro">Three 60-second mini-games that reset at 00:00 UTC. Come back daily to keep your streak.</p>${dailyCards()}</section>`);
  sections.push(alertsCta());
  return layout({
    title: "LootDrop — Free Games Today, Android Freebies, Steam Deals & Live Redeem Codes",
    description: `${fg.games.length} free PC & Android games, ${deals.deals.length} big Steam discounts up to 95% off, ${totalCodes} live redeem codes, ${recs.games.length} free-to-play picks, and daily gaming news.`,
    path: "/",
    origin,
    active: "free",
    body: sections.join("\n"),
    ld: [{
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "LootDrop",
      url: origin,
      description: "Automated English gaming portal for free PC & Android games, Steam deals, redeem codes, game recommendations, and gaming news.",
    }],
  });
}

const HUB_META: Record<PlatformHub, { title: string; h1: string; desc: string; path: string; active: "android" | "free" }> = {
  android: {
    title: "Free Android & Mobile Games Today — Giveaways, Perks & Codes | LootDrop",
    h1: "Free Android & Mobile Games",
    desc: "Live 100%-off Android and iOS game giveaways, mobile loot perks, mobile redeem codes, and mobile gaming news. Updated automatically every 2 hours.",
    path: "/android",
    active: "android",
  },
  steam: {
    title: "Free Steam Games Today — 100% Off Steam Giveaways | LootDrop",
    h1: "Free Steam Games Today",
    desc: "Every Steam game currently 100% off to keep forever, plus top Steam discounts. Auto-updated every 2 hours.",
    path: "/free-games/steam",
    active: "free",
  },
  epic: {
    title: "Free Epic Games Store Games This Week & Upcoming Mystery Games | LootDrop",
    h1: "Free Epic Games Store Games",
    desc: "Claim this week's free Epic Games Store giveaways and preview upcoming free Mystery Games before they expire.",
    path: "/free-games/epic",
    active: "free",
  },
  pc: {
    title: "Free PC Games Today — Steam, Epic, GOG & IndieGala | LootDrop",
    h1: "Free PC Games Today",
    desc: "All currently free-to-keep PC games across Steam, Epic Games Store, GOG, IndieGala, and itch.io.",
    path: "/free-games/pc",
    active: "free",
  },
  console: {
    title: "Free Console Games Today — PlayStation, Xbox & Switch | LootDrop",
    h1: "Free Console Games & Perks",
    desc: "Current free game giveaways and perks for PlayStation, Xbox, and Nintendo Switch players.",
    path: "/free-games/console",
    active: "free",
  },
};

export function platformHubPage(
  hub: PlatformHub,
  fg: FreeGamesResult,
  origin: string,
  extra?: { codes?: LiveCodesResult; news?: NewsResult; deals?: DealsResult }
): string {
  const m = HUB_META[hub];
  const filtered = sortFreeGames(filterFreeGamesByHub(fg.games, hub));
  const mobileSlugs = ["genshin-impact", "honkai-star-rail", "wuthering-waves", "zenless-zone-zero", "mobile-legends", "free-fire", "brawl-stars", "clash-royale"];
  const mobileCodes = hub === "android" && extra?.codes ? extra.codes.games.filter((g) => /mobile|android|ios|cross/i.test(g.platform) || mobileSlugs.includes(g.slug)) : [];
  const mobileNews = hub === "android" && extra?.news ? extra.news.items.filter((n) => n.source === "PocketGamer").slice(0, 6) : [];
  const faq = [
    { q: `Are these ${m.h1.toLowerCase()} really free to keep?`, a: "Yes. Every giveaway listed here links directly to an official store or verified giveaway partner. Once claimed before the deadline, full games stay in your library permanently." },
    { q: "How often does LootDrop refresh free games?", a: `Our server automatically checks GamerPower (including Android & iOS feeds) and Epic Games Store every 2 hours. Last checked: ${utcStamp(fg.fetchedAt)}.` },
  ];
  const parts: string[] = [
    `<div class="crumb"><a href="/free-games">Free Games</a> › ${esc(m.h1)}</div>`,
    `<div class="page-head"><div><h1>${esc(m.h1)}</h1><p class="sub">${esc(m.desc)}</p></div><div class="meta">${filtered.length} active · Updated ${esc(utcStamp(fg.fetchedAt))}</div></div>`,
    `<div class="hub-pills" aria-label="Platform hubs"><a class="hub-pill" href="/free-games">All Platforms</a><a class="hub-pill${hub === "android" ? " on" : ""}" href="/android">Android &amp; Mobile</a><a class="hub-pill${hub === "steam" ? " on" : ""}" href="/free-games/steam">Steam</a><a class="hub-pill${hub === "epic" ? " on" : ""}" href="/free-games/epic">Epic Games</a><a class="hub-pill${hub === "pc" ? " on" : ""}" href="/free-games/pc">PC</a><a class="hub-pill${hub === "console" ? " on" : ""}" href="/free-games/console">Console</a></div>`,
    adSlot("top"),
    filtered.length
      ? `<div class="grid">${filtered.map(gameCard).join("")}</div>`
      : `<div class="notice">No active ${esc(hub.toUpperCase())} giveaways right at this hour — check back in 2 hours or browse <a href="/free-games">all free games</a> and <a href="/deals">big deals</a>.</div>`,
  ];
  if (hub === "epic") {
    parts.push(`<div class="hub-pills" aria-label="Epic tools"><a class="hub-pill" href="/free-games/epic-next">Live Next Free Game Countdown →</a><a class="hub-pill" href="/free-games/epic-archive">2026 Epic Free Games Archive →</a></div>`);
    if (fg.upcoming.length) {
      const upHtml = fg.upcoming.map((g) => `<div class="up-card">${g.image ? imgTag(g.image, "", 'loading="lazy"') : ""}<div><div class="k">Free next</div><h3>${esc(displayTitle(g.title))}</h3>${g.endDate ? `<span class="ends" data-ends="${esc(g.endDate)}" data-starts>${esc(fmtDate(g.endDate))}</span>` : ""}</div></div>`).join("");
      parts.push(`<section class="section"><div class="section-head"><h2>Coming Next on Epic Games</h2><a href="/free-games/epic-next">Live countdown →</a></div><div class="upcoming">${upHtml}</div></section>`);
    }
  }
  if (mobileCodes.length) {
    parts.push(`<section class="section"><div class="section-head"><h2>Active Mobile &amp; Android Redeem Codes</h2><a href="/codes">All codes →</a></div><div class="code-grid">${mobileCodes.map(gameTile).join("")}</div></section>`);
  }
  if (mobileNews.length) {
    parts.push(`<section class="section"><div class="section-head"><h2>Latest Android &amp; Mobile Gaming News</h2><a href="/news">All news →</a></div><div class="news-grid">${mobileNews.map(newsCard).join("")}</div></section>`);
  }
  if ((hub === "steam" || hub === "pc") && extra?.deals?.deals.length) {
    parts.push(`<section class="section"><div class="section-head"><h2>Top ${hub === "steam" ? "Steam &amp; " : ""}PC Deals Right Now</h2><a href="/deals">All ${extra.deals.deals.length} deals →</a></div><div class="grid">${extra.deals.deals.slice(0, 4).map(dealCard).join("")}</div></section>`);
  }
  parts.push(adSlot("infeed"));
  parts.push(`<section class="section"><div class="section-head"><h2>FAQ</h2></div>${faq.map((f) => `<details class="faq"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("")}</section>`);
  parts.push(alertsCta());
  return layout({
    title: m.title,
    description: m.desc,
    path: m.path,
    origin,
    active: m.active,
    body: parts.join("\n"),
    ld: [
      {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: m.h1,
        numberOfItems: filtered.length,
        itemListElement: filtered.slice(0, 20).map((g, i) => ({ "@type": "ListItem", position: i + 1, name: g.title, url: g.url })),
      },
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
      },
    ],
  });
}

export function dealsPage(data: DealsResult, origin: string): string {
  data = { ...data, deals: dedupeDealsByTitle(data.deals) };
  const storeCounts = new Map<string, number>();
  for (const d of data.deals) storeCounts.set(d.storeName, (storeCounts.get(d.storeName) || 0) + 1);
  const topStores = Array.from(storeCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 7);
  const chips = [`<button class="chip on" data-filter="all" aria-pressed="true">All <small>${data.deals.length}</small></button>`]
    .concat(topStores.map(([s, c]) => `<button class="chip" data-filter="${esc(s.toLowerCase())}" aria-pressed="false">${esc(s)} <small>${c}</small></button>`))
    .join("");
  const body = [
    `<div class="page-head"><div><h1>Big PC &amp; Steam Deals (50–95% Off)</h1><p class="sub">PC game discounts of 50% or more, ${data.source === "steam" ? "from the Steam Store specials list" : "compared across PC stores via CheapShark"}. Updated automatically every 2 hours.</p></div><div class="meta">${data.deals.length} live deals · Updated ${esc(utcStamp(data.fetchedAt))}</div></div>`,
    data.deals.length === 0 ? `<div class="notice">${data.stale ? "Deal sources are temporarily unavailable and the last saved list is too old to show, so deals are hidden until fresh prices are available." : "No deals are available right now. The list refreshes automatically."} Meanwhile, see <a href="/free-games">today's free games</a>.</div>` : data.fallback ? '<div class="notice">Deal sources are briefly unavailable, so this is the last saved list from the time shown above.</div>' : "",
    adSlot("top"),
    `<div class="filters" role="group" aria-label="Filter deals by store">${chips}</div>`,
    `<div class="grid" id="free-grid">${data.deals.map(dealCard).join("")}</div>`,
    `<p class="meta hidden" id="filter-empty">No deals for this store right now.</p>`,
    adSlot("infeed"),
    alertsCta(),
  ].join("\n");
  return layout({
    title: `Big PC & Steam Game Deals — Up to 95% Off (${data.deals.length} Live) | LootDrop`,
    description: `Compare ${data.deals.length} top-rated PC and Steam game discounts up to 95% off with Metacritic & Steam ratings. Auto-refreshed every 2 hours.`,
    path: "/deals",
    origin,
    active: "deals",
    body,
    ld: [{
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: "Big PC & Steam Deals",
      numberOfItems: data.deals.length,
      itemListElement: data.deals.slice(0, 20).map((d, i) => ({ "@type": "ListItem", position: i + 1, name: `${d.title} (${d.salePrice}, -${d.savingsPct}%)`, url: d.dealUrl })),
    }],
  });
}

export function recommendationsPage(data: RecommendationsResult, origin: string): string {
  const genreTiles = GENRES.map((g) => {
    const cnt = data.games.filter(g.match).length;
    return `<a class="genre-tile" href="/games/${g.slug}">${esc(g.name)}<span>${cnt} games</span></a>`;
  }).join("");
  const featured = data.games.slice(0, 24);
  const browserPicks = data.games.filter((g) => /browser/i.test(g.platform)).slice(0, 8);
  const curatedHubs = getActiveFilterHubs(data.games);
  const curatedHubHtml = curatedHubs.length
    ? `<section class="section"><div class="section-head"><h2>Curated Free-to-Play Hubs</h2></div><div class="genre-grid">${curatedHubs.map(({ hub, count }) => `<a class="genre-tile" href="/games/${hub.slug}">${esc(hub.name)}<span>${count} games</span></a>`).join("")}</div></section>`
    : "";
  const parts = [
    `<div class="page-head"><div><h1>Free-to-Play Game Recommendations</h1><p class="sub">Discover ${data.games.length} top free-to-play PC and Web Browser games across 10 genres. Updated automatically every 2 hours.</p></div><div class="meta">${data.games.length} games · Updated ${esc(utcStamp(data.fetchedAt))}</div></div>`,
    adSlot("top"),
    `<section class="section" style="padding-top:6px"><div class="section-head"><h2>Browse by Genre</h2><a href="/trending-free">Most played on Steam →</a></div><div class="genre-grid">${genreTiles}</div></section>`,
    curatedHubHtml,
    `<section class="section"><div class="section-head"><h2>Featured Free-to-Play Picks</h2></div><div class="grid">${featured.map(recCard).join("")}</div></section>`,
  ];
  if (browserPicks.length) {
    parts.push(`<section class="section"><div class="section-head"><h2>Play Instantly in Your Browser (No Download)</h2></div><div class="grid">${browserPicks.map(recCard).join("")}</div></section>`);
  }
  parts.push(adSlot("infeed"));
  parts.push(alertsCta());
  return layout({
    title: `Best Free-to-Play Games to Play Now (${data.games.length} Picks) | LootDrop`,
    description: `Browse ${data.games.length} free-to-play PC and browser game recommendations across Shooter, MMORPG, RPG, Strategy, MOBA, Battle Royale, Anime, Racing, Sports and Card Games.`,
    path: "/recommendations",
    origin,
    active: "games",
    body: parts.join("\n"),
    ld: [{ "@context": "https://schema.org", "@type": "CollectionPage", name: "Free-to-Play Game Recommendations", url: origin + "/recommendations" }],
  });
}

export function genrePage(genre: GenreDef, data: RecommendationsResult, origin: string): string {
  const matched = data.games.filter(genre.match);
  const path = `/games/${genre.slug}`;
  const faq = [
    { q: `How many free ${genre.name} games are listed?`, a: `LootDrop currently tracks ${matched.length} free-to-play ${genre.name} games, updated automatically every 2 hours from the FreeToGame catalog.` },
    { q: `Are these ${genre.name} games completely free to play?`, a: "Yes, every game listed here is free to download or play in your browser on its official platform." },
  ];
  const body = [
    `<div class="crumb"><a href="/recommendations">Game Recommendations</a> › ${esc(genre.name)}</div>`,
    `<div class="page-head"><div><h1>${esc(genre.h1 || `Best Free ${genre.name} Games`)}</h1><p class="sub">${esc(genre.description)}</p></div><div class="meta">${matched.length} free games · Updated ${esc(utcStamp(data.fetchedAt))}</div></div>`,
    `<div class="hub-pills" aria-label="Genres"><a class="hub-pill" href="/recommendations">All Genres</a>${GENRES.map((g) => `<a class="hub-pill${g.slug === genre.slug ? " on" : ""}" href="/games/${g.slug}">${esc(g.name)}</a>`).join("")}</div>`,
    adSlot("top"),
    `<div class="grid">${matched.slice(0, 48).map(recCard).join("")}</div>`,
    adSlot("infeed"),
    `<section class="section"><div class="section-head"><h2>FAQ</h2></div>${faq.map((f) => `<details class="faq"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("")}</section>`,
    alertsCta(),
  ].join("\n");
  return layout({
    title: `Best Free ${genre.name} Games (${matched.length} Picks) | LootDrop`,
    description: `${genre.description} Browse ${matched.length} free-to-play ${genre.name} titles with official links.`,
    path,
    origin,
    active: "games",
    body,
    ld: [
      {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: `Best Free ${genre.name} Games`,
        numberOfItems: matched.length,
        itemListElement: matched.slice(0, 20).map((g, i) => ({ "@type": "ListItem", position: i + 1, name: g.title, url: g.url })),
      },
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
      },
    ],
  });
}

export function newsPage(data: NewsResult, origin: string): string {
  const counts = new Map<string, number>();
  for (const n of data.items) counts.set(n.source, (counts.get(n.source) || 0) + 1);
  const chips = [`<button class="chip on" data-filter="all" aria-pressed="true">All <small>${data.items.length}</small></button>`]
    .concat(Array.from(counts.entries()).map(([s, c]) => `<button class="chip" data-filter="${esc(s.toLowerCase())}" aria-pressed="false">${esc(s)} <small>${c}</small></button>`))
    .join("");
  const body = [
    `<div class="page-head"><div><h1>Latest Gaming News &amp; Updates</h1><p class="sub">Fresh PC, console, and Android/mobile gaming headlines aggregated automatically every 2 hours from PC Gamer, Eurogamer, and PocketGamer.</p></div><div class="meta">${data.items.length} headlines · Updated ${esc(utcStamp(data.fetchedAt))}</div></div>`,
    adSlot("top"),
    `<div class="filters" role="group" aria-label="Filter news by source">${chips}</div>`,
    `<div class="news-grid" id="free-grid">${data.items.map(newsCard).join("")}</div>`,
    `<p class="meta hidden" id="filter-empty">No news items from this source right now.</p>`,
    adSlot("infeed"),
    alertsCta(),
  ].join("\n");
  return layout({
    title: "Latest Gaming News — PC, Console & Android Updates | LootDrop",
    description: "Read the latest PC, console, and Android/mobile gaming news headlines from PC Gamer, Eurogamer, and PocketGamer, updated automatically every 2 hours.",
    path: "/news",
    origin,
    active: "news",
    noindex: true,
    body,
    ld: [{ "@context": "https://schema.org", "@type": "CollectionPage", name: "Latest Gaming News", url: origin + "/news" }],
  });
}

function xmlEsc(s: string): string {
  return s.replace(/[&<>'"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&apos;', '"': '&quot;' }[c]!));
}

export function rssFeed(
  fg: FreeGamesResult,
  deals: DealsResult,
  codes: LiveCodesResult,
  origin: string
): string {
  const items: { title: string; link: string; guid: string; pubDate: string; desc: string }[] = [];
  for (const g of fg.games.slice(0, 15)) {
    items.push({
      title: `[FREE] ${g.title} (${g.store})${g.worth ? ` — was ${g.worth}` : ""}`,
      link: `${origin}/free-games`,
      guid: `${origin}/free-games#${g.id}`,
      pubDate: new Date(g.published || fg.fetchedAt).toUTCString(),
      desc: g.description || `Claim ${g.title} free on ${g.store}.`,
    });
  }
  for (const d of deals.deals.slice(0, 10)) {
    items.push({
      title: `[-${d.savingsPct}% DEAL] ${d.title} — ${d.salePrice} (was ${d.normalPrice}) on ${d.storeName}`,
      link: `${origin}/deals`,
      guid: `${origin}/deals#${d.id}`,
      pubDate: new Date(deals.fetchedAt).toUTCString(),
      desc: `Save ${d.savingsPct}% on ${d.title} at ${d.storeName}.`,
    });
  }
  for (const g of codes.games.slice(0, 6)) {
    items.push({
      title: `[CODES] ${g.name} — ${g.active.length} Active Redeem Codes`,
      link: `${origin}/codes/${g.slug}`,
      guid: `${origin}/codes/${g.slug}#${codes.fetchedAt.slice(0, 10)}`,
      pubDate: new Date(codes.fetchedAt).toUTCString(),
      desc: `${g.active.length} active ${g.name} codes and rewards, updated automatically.`,
    });
  }
  const itemXml = items.map((it) => `  <item>\n    <title>${xmlEsc(it.title)}</title>\n    <link>${xmlEsc(it.link)}</link>\n    <guid isPermaLink="false">${xmlEsc(it.guid)}</guid>\n    <pubDate>${it.pubDate}</pubDate>\n    <description>${xmlEsc(it.desc)}</description>\n  </item>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n<channel>\n  <title>LootDrop — Free Games, Steam Deals &amp; Live Redeem Codes</title>\n  <link>${origin}</link>\n  <description>Automated feed of 100%-off PC &amp; Android games, big Steam discounts, and live redeem codes.</description>\n  <language>en-us</language>\n  <atom:link href="${origin}/rss.xml" rel="self" type="application/rss+xml" />\n  <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>\n${itemXml}\n</channel>\n</rss>\n`;
}
