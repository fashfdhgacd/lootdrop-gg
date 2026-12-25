// Phase 2 Automated SEO Content Pages:
// - Curated Steam Deal & Historical Low detail pages (/deal/:slug)
// - Epic Games Next Free Game Countdown & Persistent Archive (/free-games/epic-next, /free-games/epic-archive)
// - Live Trending Free Steam Games (/trending-free) & Official Steam Sale Countdown (/steam-sale-countdown)
// - Free In-Game Loot & Twitch Drops (/drops) & Official YouTube Gaming Trailers (/videos)
import { adSlot } from "./config/ads";
import type { FreeGamesResult } from "./free-games";
import type {
  DealItem,
  DealsResult,
  EpicArchiveResult,
  LootDropItem,
  LootDropsResult,
  TwitchDropCampaign,
  TwitchDropsResult,
  TrendingSteamGame,
  TrendingSteamResult,
  VideoItem,
  VideosResult,
} from "./content-store";
import { alertsCta, displayTitle, esc, fmtDate, gameCard, imgTag, layout } from "./pages";
import { dealCard } from "./pages-extra";

function utcStamp(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC", hour12: false,
  }) + " UTC";
}

function fmtNum(n: number): string {
  return Number(n || 0).toLocaleString("en-US");
}

// ---------- 1. Individual Steam Deal & Historical Low Page (/deal/:slug) ----------
export function dealDetailPage(deal: DealItem, allDeals: DealItem[], origin: string): string {
  const title = displayTitle(deal.title);
  const saleNum = Number(deal.salePrice.replace(/[^0-9.]/g, "")) || 0;
  const normalNum = Number(deal.normalPrice.replace(/[^0-9.]/g, "")) || 0;
  const savedDollars = Math.max(0, normalNum - saleNum).toFixed(2);
  const ratingLine = deal.steamRatingPercent
    ? `★ ${deal.steamRatingPercent}% ${deal.steamRatingText || "Positive"}${deal.steamRatingCount ? ` (${fmtNum(deal.steamRatingCount)} Steam reviews)` : ""}`
    : deal.metacriticScore
      ? `Metacritic ${deal.metacriticScore}/100`
      : "Verified PC deal";

  const offers = [
    { storeName: deal.storeName, salePrice: deal.salePrice, normalPrice: deal.normalPrice, savingsPct: deal.savingsPct, dealUrl: deal.dealUrl, best: true },
    ...(deal.otherStores || []).map((o) => ({ ...o, best: false })),
  ];

  const offersRows = offers
    .map((o) =>
      `<tr>` +
      `<td><strong>${esc(o.storeName)}</strong>${o.best ? ' <span class="status-pill status-active">Best Price</span>' : ""}</td>` +
      `<td class="num"><s>${esc(o.normalPrice)}</s></td>` +
      `<td class="num"><strong class="free">${esc(o.salePrice)}</strong></td>` +
      `<td class="num">-${o.savingsPct}%</td>` +
      `<td class="num"><a class="btn btn-blue btn-sm claim-link" href="${esc(o.dealUrl)}" target="_blank" rel="nofollow noopener">Buy Now</a></td>` +
      `</tr>`
    )
    .join("");

  const related = allDeals
    .filter((d) => d.slug !== deal.slug)
    .slice(0, 8);

  const steamStoreLink = deal.steamAppId
    ? `<a class="hub-pill" href="https://store.steampowered.com/app/${esc(deal.steamAppId)}/" target="_blank" rel="nofollow noopener">View on Steam ↗</a>`
    : "";

  const body = [
    `<div class="crumb"><a href="/">Home</a> › <a href="/deals">PC &amp; Steam Deals</a> › ${esc(title)}</div>`,
    `<section class="deal-hero">`,
    `<div class="deal-hero-media">${imgTag(deal.thumb, `${title} cover`, 'loading="eager" decoding="async" width="460" height="215"', deal.thumbFallback || "")}<span class="off-deal">-${deal.savingsPct}%</span></div>`,
    `<div class="deal-hero-info">`,
    `<div class="store-line"><span class="store-name">${esc(deal.storeName)}</span><span class="f2p">Save $${esc(savedDollars)}</span></div>`,
    `<h1>${esc(title)} — ${esc(deal.salePrice)} (-${deal.savingsPct}% Off)</h1>`,
    `<p class="sub">Compare current PC &amp; Steam sale pricing for ${esc(title)}. Currently ${esc(deal.salePrice)} (normally ${esc(deal.normalPrice)}) at ${esc(deal.storeName)} — saving you $${esc(savedDollars)} (${deal.savingsPct}% off).</p>`,
    `<div class="deal-metrics">`,
    `<div class="deal-metric"><small>Sale Price</small><strong class="free">${esc(deal.salePrice)}</strong></div>`,
    `<div class="deal-metric"><small>Regular Price</small><strong><s>${esc(deal.normalPrice)}</s></strong></div>`,
    `<div class="deal-metric"><small>Discount</small><strong>-${deal.savingsPct}%</strong></div>`,
    `<div class="deal-metric"><small>Deal Score</small><strong>${esc(deal.dealRating)}/10</strong></div>`,
    `</div>`,
    `<div class="badges" style="margin:10px 0 14px"><span class="badge">${esc(ratingLine)}</span>${deal.metacriticScore ? `<span class="badge">Metacritic ${deal.metacriticScore}</span>` : ""}${deal.releaseDate ? `<span class="badge">Released ${esc(deal.releaseDate)}</span>` : ""}</div>`,
    `<div class="deal-actions"><a class="btn btn-claim" href="${esc(deal.dealUrl)}" target="_blank" rel="nofollow noopener">Get Deal at ${esc(deal.storeName)} (${esc(deal.salePrice)})</a>${steamStoreLink}</div>`,
    `</div></section>`,
    adSlot("top"),
    `<section class="section"><div class="section-head"><h2>Price Comparison &amp; Historical Value</h2><a href="/steam-sale-countdown">Next Steam Sale →</a></div>`,
    `<div class="table-wrap"><table class="data-table"><thead><tr><th>Store</th><th class="num">Normal</th><th class="num">Sale</th><th class="num">Savings</th><th class="num">Action</th></tr></thead><tbody>${offersRows}</tbody></table></div>`,
    `<div class="side-box prose-box" style="margin-top:12px"><h3>About this ${esc(title)} discount</h3><p>Tracked automatically via CheapShark every 2 hours. A ${deal.savingsPct}% discount off the regular ${esc(deal.normalPrice)} MSRP puts ${esc(title)} among the top-rated PC deals currently active (Deal Rating ${esc(deal.dealRating)}/10). Always verify regional pricing and DRM (Steam key, GOG, or Epic) on the store page before checkout.</p></div>`,
    `</section>`,
    `<div class="hub-pills" aria-label="Related hubs"><a class="hub-pill" href="/deals">All PC Deals</a><a class="hub-pill" href="/free-games">100% Free Games</a><a class="hub-pill" href="/trending-free">Trending Free Steam</a><a class="hub-pill" href="/steam-sale-countdown">Steam Sale Calendar</a><a class="hub-pill" href="/drops">Free Loot &amp; Drops</a></div>`,
    related.length ? `<section class="section"><div class="section-head"><h2>More Top PC &amp; Steam Deals</h2><a href="/deals">All ${allDeals.length} deals →</a></div><div class="grid">${related.map(dealCard).join("")}</div></section>` : "",
    adSlot("infeed"),
    alertsCta(),
  ].join("\n");

  const productLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: title,
    image: deal.thumb || deal.thumbFallback || undefined,
    description: `${title} PC game deal: ${deal.salePrice} (-${deal.savingsPct}% off regular price ${deal.normalPrice}) at ${deal.storeName}.`,
    offers: {
      "@type": "Offer",
      priceCurrency: "USD",
      price: saleNum.toFixed(2),
      availability: "https://schema.org/InStock",
      seller: { "@type": "Organization", name: deal.storeName },
      url: `${origin}/deal/${deal.slug}`,
    },
  };
  if (deal.steamRatingPercent > 0 && deal.steamRatingCount > 0) {
    productLd.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: (deal.steamRatingPercent / 20).toFixed(1),
      bestRating: "5",
      worstRating: "1",
      ratingCount: deal.steamRatingCount,
    };
  }

  return layout({
    title: `${title} Deal — ${deal.salePrice} (-${deal.savingsPct}% Off) & Price History | LootDrop`,
    description: `Get ${title} for ${deal.salePrice} (-${deal.savingsPct}% off ${deal.normalPrice}) at ${deal.storeName}. ${ratingLine}. Updated automatically every 2 hours.`,
    path: `/deal/${deal.slug}`,
    origin,
    active: "deals",
    body,
    ld: [productLd],
  });
}

// ---------- 2. Epic Games Next Free Game Countdown (/free-games/epic-next) ----------
export function epicNextPage(fg: FreeGamesResult, archive: EpicArchiveResult, origin: string): string {
  const activeEpic = fg.games.filter((g) => g.source === "epic" || /epic/i.test(g.store));
  const upcomingEpic = fg.upcoming;
  const faq = [
    { q: "What time do Epic Games Store free games reset?", a: "Epic Games Store rotates its weekly free PC games every Thursday at 15:00 UTC (10:00 AM EST / 11:00 AM EDT / 22:00 WIB). During December holiday mystery events, games can rotate daily at 16:00 UTC." },
    { q: "Do I keep Epic Games Store free games forever?", a: "Yes. Once you claim a free game on your Epic Games account before the countdown hits zero, it stays in your library permanently at no cost." },
    { q: "How does LootDrop know next week's Epic free game?", a: "We pull directly from Epic Games Store's official public promotions feed every 2 hours, so announced upcoming titles appear here automatically." },
  ];

  const upcomingHtml = upcomingEpic.length
    ? `<div class="upcoming">${upcomingEpic.map((g) => `<div class="up-card">${imgTag(g.image, `${displayTitle(g.title)} upcoming`, 'loading="lazy" decoding="async" width="240" height="135"')}<div><div class="k">Free Next on Epic</div><h3>${esc(displayTitle(g.title))}</h3>${g.description ? `<p class="rec-desc" style="margin:4px 0 6px">${esc(g.description)}</p>` : ""}${g.endDate ? `<span class="ends" data-ends="${esc(g.endDate)}" data-starts>${esc(fmtDate(g.endDate))}</span>` : ""}</div></div>`).join("")}</div>`
    : `<div class="notice">Epic Games Store has not revealed next week's mystery title yet — check back right as the Thursday 15:00 UTC countdown hits zero!</div>`;

  const body = [
    `<div class="crumb"><a href="/free-games">Free Games</a> › <a href="/free-games/epic">Epic Games</a> › Next Free Game Countdown</div>`,
    `<div class="page-head"><div><h1>Next Epic Games Free Game — Live Countdown</h1><p class="sub">Live countdown to the next Epic Games Store free game drop (every Thursday at 15:00 UTC), plus this week's claimable games and next week's reveal.</p></div><div class="meta">Updated ${esc(utcStamp(fg.fetchedAt))}</div></div>`,
    `<div class="hub-pills" aria-label="Epic hubs"><a class="hub-pill" href="/free-games/epic">Epic Free Games</a><a class="hub-pill on" href="/free-games/epic-next">Next Game Countdown</a><a class="hub-pill" href="/free-games/epic-archive">2026 Epic Archive (${archive.items.length})</a><a class="hub-pill" href="/free-games">All Free Games</a></div>`,
    `<section class="countdown-box" aria-label="Next Epic Games rotation countdown">`,
    `<div class="countdown-label">Next Epic Games Store Free Game Rotation</div>`,
    `<div class="countdown-grid" data-countdown-iso="next-epic-thursday"><div class="cd-cell"><b data-cd="d">--</b><span>Days</span></div><div class="cd-cell"><b data-cd="h">--</b><span>Hours</span></div><div class="cd-cell"><b data-cd="m">--</b><span>Min</span></div><div class="cd-cell"><b data-cd="s">--</b><span>Sec</span></div></div>`,
    `<p class="countdown-note">Resets every Thursday at 15:00 UTC · <span data-local-time="next-epic-thursday">Your local time loads automatically</span></p>`,
    `</section>`,
    adSlot("top"),
    `<section class="section"><div class="section-head"><h2>Coming Next on Epic Games</h2><a href="/free-games/epic-archive">Full 2026 Archive →</a></div>${upcomingHtml}</section>`,
    `<section class="section"><div class="section-head"><h2>Claimable Right Now on Epic Games (${activeEpic.length})</h2><a href="/free-games">All ${fg.games.length} free games →</a></div>${activeEpic.length ? `<div class="grid">${activeEpic.map(gameCard).join("")}</div>` : `<div class="notice">Checking Epic Games Store feed — refresh shortly or browse <a href="/free-games">all active free games</a>.</div>`}</section>`,
    adSlot("infeed"),
    `<section class="section"><div class="section-head"><h2>Epic Free Games FAQ</h2></div>${faq.map((f) => `<details class="faq"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("")}</section>`,
    alertsCta(),
  ].join("\n");

  return layout({
    title: "Next Epic Games Free Game Countdown & Upcoming Reveal (2026) | LootDrop",
    description: `Live countdown to the next Epic Games Store free game drop (Thursday 15:00 UTC). See ${activeEpic.length} current freebies and ${upcomingEpic.length} upcoming reveals.`,
    path: "/free-games/epic-next",
    origin,
    active: "free",
    body,
    ld: [{
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    }],
  });
}

// ---------- 3. Epic Games Persistent Archive (/free-games/epic-archive) ----------
export function epicArchivePage(archive: EpicArchiveResult, fg: FreeGamesResult, origin: string): string {
  const activeCount = archive.items.filter((i) => i.status === "active").length;
  const upcomingCount = archive.items.filter((i) => i.status === "upcoming").length;

  const cards = archive.items.map((item) => {
    const statusLabel = item.status === "active" ? "Free Now" : item.status === "upcoming" ? "Coming Next" : "Ended";
    const statusClass = item.status === "active" ? "status-active" : item.status === "upcoming" ? "status-upcoming" : "status-ended";
    const dateLabel = item.status === "active" && item.endDate
      ? `Ends ${fmtDate(item.endDate)}`
      : item.status === "upcoming" && item.endDate
        ? `Starts ${fmtDate(item.endDate)}`
        : `Tracked ${fmtDate(item.firstSeen)}`;
    return `<article class="card" data-group="${esc(item.status)}">` +
      `<div class="thumb">${imgTag(item.image, `${displayTitle(item.title)} Epic Games`, 'loading="lazy" decoding="async" width="460" height="215"')}</div>` +
      `<div class="card-body">` +
      `<div class="store-line"><span class="store-name">Epic Games</span><span class="status-pill ${statusClass}">${statusLabel}</span></div>` +
      `<h3>${esc(displayTitle(item.title))}</h3>` +
      `${item.description ? `<p class="rec-desc">${esc(item.description)}</p>` : ""}` +
      `<div class="price-row"><div class="price">${item.worth ? `<s>${esc(item.worth)}</s>` : ""}<span class="free">FREE</span></div><span class="ends">${esc(dateLabel)}</span></div>` +
      `<a class="btn ${item.status === "active" ? "btn-claim" : "btn-ghost"}" href="${esc(item.url)}" target="_blank" rel="nofollow noopener">${item.status === "active" ? "Claim Free" : "View on Epic"}</a>` +
      `</div></article>`;
  }).join("");

  const body = [
    `<div class="crumb"><a href="/free-games">Free Games</a> › <a href="/free-games/epic">Epic Games</a> › Archive</div>`,
    `<div class="page-head"><div><h1>All Epic Games Free Games Archive (2026)</h1><p class="sub">Complete automatically logged history of Epic Games Store free PC giveaways tracked by LootDrop — including currently claimable titles and upcoming drops.</p></div><div class="meta">${archive.items.length} logged · Updated ${esc(utcStamp(archive.fetchedAt || fg.fetchedAt))}</div></div>`,
    `<div class="hub-pills" aria-label="Epic hubs"><a class="hub-pill" href="/free-games/epic">Epic Free Games</a><a class="hub-pill" href="/free-games/epic-next">Next Game Countdown</a><a class="hub-pill on" href="/free-games/epic-archive">2026 Epic Archive</a><a class="hub-pill" href="/free-games">All Free Games</a></div>`,
    `<div class="filters" role="group" aria-label="Filter archive by status"><button class="chip on" data-filter="all" aria-pressed="true">All <small>${archive.items.length}</small></button><button class="chip" data-filter="active" aria-pressed="false">Free Now <small>${activeCount}</small></button>${upcomingCount ? `<button class="chip" data-filter="upcoming" aria-pressed="false">Coming Next <small>${upcomingCount}</small></button>` : ""}<button class="chip" data-filter="ended" aria-pressed="false">Ended <small>${Math.max(0, archive.items.length - activeCount - upcomingCount)}</small></button></div>`,
    adSlot("top"),
    archive.items.length
      ? `<div class="grid" id="free-grid">${cards}</div>`
      : `<div class="notice">Archive is populating from Epic Games Store's live feed — check back shortly!</div>`,
    `<p class="meta hidden" id="filter-empty">No archived games match this filter yet.</p>`,
    adSlot("infeed"),
    alertsCta(),
  ].join("\n");

  return layout({
    title: `All Epic Games Free Games Archive (2026) — ${archive.items.length} Games Logged | LootDrop`,
    description: `Browse the auto-updated 2026 Epic Games Store free games archive. Track active giveaways, upcoming Thursday drops, and past freebies.`,
    path: "/free-games/epic-archive",
    origin,
    active: "free",
    body,
    ld: [{
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: "Epic Games Free Games Archive 2026",
      numberOfItems: archive.items.length,
      itemListElement: archive.items.slice(0, 25).map((g, i) => ({ "@type": "ListItem", position: i + 1, name: g.title, url: g.url })),
    }],
  });
}

// ---------- 4. Live Trending Free Steam Games (/trending-free) ----------
function trendCard(g: TrendingSteamGame): string {
  const delta = g.lastWeekRank > 0 ? g.lastWeekRank - g.rank : 0;
  const move = delta > 0 ? `▲ ${delta}` : delta < 0 ? `▼ ${Math.abs(delta)}` : "•";
  return `<article class="card" data-group="${g.isFree ? "free" : "paid"}">` +
    `<div class="thumb">${imgTag(g.thumb, `${g.name} Steam`, 'loading="lazy" decoding="async" width="460" height="215"', g.thumbFallback)}<span class="off-deal">#${g.rank}</span></div>` +
    `<div class="card-body">` +
    `<div class="store-line"><span class="store-name">Rank #${g.rank} (${move})</span>${g.isFree ? '<span class="f2p">Free to Play</span>' : '<span class="badge">Steam Chart</span>'}</div>` +
    `<h3>${esc(displayTitle(g.name))}</h3>` +
    `<div class="price-row"><div class="price"><span class="free">${fmtNum(g.peakPlayers)}</span></div><span class="ends">24h peak players</span></div>` +
    `<a class="btn btn-claim" href="${esc(g.storeUrl)}" target="_blank" rel="nofollow noopener">${g.isFree ? "Play Free on Steam" : "View on Steam"}</a>` +
    `</div></article>`;
}

export function trendingFreePage(data: TrendingSteamResult, deals: DealsResult, origin: string): string {
  const freeOnly = data.games.filter((g) => g.isFree);
  const body = [
    `<div class="page-head"><div><h1>Most Played Free Steam Games Right Now</h1><p class="sub">Live Steam Charts concurrent player rankings synced every 2 hours from Steam's public Web API — highlighting the hottest free-to-play PC games right now.</p></div><div class="meta">${freeOnly.length} free in Top ${data.games.length} · Updated ${esc(utcStamp(data.fetchedAt))}</div></div>`,
    `<div class="hub-pills" aria-label="Steam hubs"><a class="hub-pill on" href="/trending-free">Trending Free Steam</a><a class="hub-pill" href="/steam-sale-countdown">Steam Sale Countdown</a><a class="hub-pill" href="/free-games/steam">Free Steam Giveaways</a><a class="hub-pill" href="/deals">Big Steam Deals (${deals.deals.length})</a></div>`,
    adSlot("top"),
    `<div class="filters" role="group" aria-label="Filter Steam chart"><button class="chip on" data-filter="all" aria-pressed="true">All Top ${data.games.length} <small>${data.games.length}</small></button><button class="chip" data-filter="free" aria-pressed="false">Free to Play Only <small>${freeOnly.length}</small></button><button class="chip" data-filter="paid" aria-pressed="false">Paid Hits <small>${Math.max(0, data.games.length - freeOnly.length)}</small></button></div>`,
    data.games.length
      ? `<div class="grid" id="free-grid">${data.games.map(trendCard).join("")}</div>`
      : `<div class="notice">Steam Charts API is momentarily busy — check back in a few minutes or browse <a href="/recommendations">420+ free-to-play games</a>.</div>`,
    `<p class="meta hidden" id="filter-empty">No games match this filter.</p>`,
    deals.deals.length ? `<section class="section"><div class="section-head"><h2>Top Steam &amp; PC Discounts Today</h2><a href="/deals">All ${deals.deals.length} deals →</a></div><div class="grid">${deals.deals.slice(0, 4).map(dealCard).join("")}</div></section>` : "",
    adSlot("infeed"),
    alertsCta(),
  ].join("\n");

  return layout({
    title: `Most Played Free Steam Games Right Now (Live Player Counts) | LootDrop`,
    description: `See the top ${freeOnly.length} most played free-to-play Steam games right now with live 24-hour peak concurrent player counts, updated every 2 hours.`,
    path: "/trending-free",
    origin,
    active: "games",
    body,
    ld: [{
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: "Most Played Free Steam Games Right Now",
      numberOfItems: freeOnly.length || data.games.length,
      itemListElement: (freeOnly.length ? freeOnly : data.games).slice(0, 20).map((g, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: `${g.name} (${fmtNum(g.peakPlayers)} peak players)`,
        url: g.storeUrl,
      })),
    }],
  });
}

// ---------- 5. Official Steam Sale Countdown (/steam-sale-countdown) ----------
interface SteamSaleEvent {
  name: string;
  kind: "Major Seasonal Sale" | "Steam Next Fest" | "Themed Fest";
  startIso: string;
  endIso: string;
  notes: string;
}

const STEAM_SALES_CALENDAR: SteamSaleEvent[] = [
  { name: "Steam Winter Sale 2026", kind: "Major Seasonal Sale", startIso: "2026-12-17T18:00:00Z", endIso: "2027-01-04T18:00:00Z", notes: "Biggest end-of-year discounts across thousands of PC games + Steam Awards." },
  { name: "Steam Next Fest: February 2027", kind: "Steam Next Fest", startIso: "2027-02-22T18:00:00Z", endIso: "2027-03-01T18:00:00Z", notes: "Hundreds of free playable upcoming PC game demos and developer livestreams." },
  { name: "Steam Spring Sale 2027", kind: "Major Seasonal Sale", startIso: "2027-03-18T17:00:00Z", endIso: "2027-03-25T17:00:00Z", notes: "One of Valve's four major annual seasonal sales with store-wide discounts." },
  { name: "Steam Next Fest: June 2027", kind: "Steam Next Fest", startIso: "2027-06-14T17:00:00Z", endIso: "2027-06-21T17:00:00Z", notes: "Summer showcase of free playable demos for upcoming indie and AA titles." },
  { name: "Steam Summer Sale 2027", kind: "Major Seasonal Sale", startIso: "2027-06-24T17:00:00Z", endIso: "2027-07-08T17:00:00Z", notes: "Two-week flagship summer sale with deep historical lows and discovery queue rewards." },
  { name: "Steam Autumn Sale 2027", kind: "Major Seasonal Sale", startIso: "2027-09-29T17:00:00Z", endIso: "2027-10-06T17:00:00Z", notes: "Major seasonal sale ahead of Q4 releases." },
  { name: "Steam Next Fest: October 2027", kind: "Steam Next Fest", startIso: "2027-10-18T17:00:00Z", endIso: "2027-10-25T17:00:00Z", notes: "Autumn festival of free PC demos." },
  { name: "Steam Winter Sale 2027", kind: "Major Seasonal Sale", startIso: "2027-12-16T18:00:00Z", endIso: "2028-01-03T18:00:00Z", notes: "Annual holiday blowout sale across the entire Steam catalog." },
];

export function steamSaleCountdownPage(deals: DealsResult, origin: string): string {
  const now = Date.now();
  const activeSale = STEAM_SALES_CALENDAR.find((e) => Date.parse(e.startIso) <= now && Date.parse(e.endIso) > now) || null;
  const nextSale = STEAM_SALES_CALENDAR.find((e) => Date.parse(e.startIso) > now) || STEAM_SALES_CALENDAR[STEAM_SALES_CALENDAR.length - 1];
  const targetEvent = activeSale || nextSale;
  const targetIso = activeSale ? activeSale.endIso : nextSale.startIso;
  const countdownTitle = activeSale
    ? `${activeSale.name} is LIVE NOW — Ends In:`
    : `Next Steam Event: ${nextSale.name} Starts In:`;

  const rows = STEAM_SALES_CALENDAR.map((e) => {
    const startMs = Date.parse(e.startIso);
    const endMs = Date.parse(e.endIso);
    const status = startMs <= now && endMs > now
      ? '<span class="status-pill status-active">Live Now</span>'
      : endMs <= now
        ? '<span class="status-pill status-ended">Ended</span>'
        : '<span class="status-pill status-upcoming">Upcoming</span>';
    return `<tr><td><strong>${esc(e.name)}</strong><div class="meta">${esc(e.notes)}</div></td><td>${esc(e.kind)}</td><td>${esc(fmtDate(e.startIso))} – ${esc(fmtDate(e.endIso))}</td><td>${status}</td></tr>`;
  }).join("");

  const body = [
    `<div class="crumb"><a href="/deals">Deals</a> › Steam Sale Countdown</div>`,
    `<div class="page-head"><div><h1>Next Steam Sale Countdown &amp; 2026–2027 Schedule</h1><p class="sub">Track every major Steam Seasonal Sale and Steam Next Fest with a live countdown in your local timezone, plus today's biggest live PC game discounts.</p></div><div class="meta">Updated ${esc(utcStamp(deals.fetchedAt))}</div></div>`,
    `<div class="hub-pills" aria-label="Steam deal hubs"><a class="hub-pill on" href="/steam-sale-countdown">Steam Sale Calendar</a><a class="hub-pill" href="/deals">Live Steam Deals (${deals.deals.length})</a><a class="hub-pill" href="/trending-free">Trending Free Steam</a><a class="hub-pill" href="/free-games/steam">100% Free Steam Games</a></div>`,
    `<section class="countdown-box" aria-label="Steam Sale countdown">`,
    `<div class="countdown-label">${esc(countdownTitle)}</div>`,
    `<div class="countdown-grid" data-countdown-iso="${esc(targetIso)}"><div class="cd-cell"><b data-cd="d">--</b><span>Days</span></div><div class="cd-cell"><b data-cd="h">--</b><span>Hours</span></div><div class="cd-cell"><b data-cd="m">--</b><span>Min</span></div><div class="cd-cell"><b data-cd="s">--</b><span>Sec</span></div></div>`,
    `<p class="countdown-note">${esc(targetEvent.name)} (${esc(fmtDate(targetEvent.startIso))} – ${esc(fmtDate(targetEvent.endIso))}) · <span data-local-time="${esc(targetIso)}">Local time</span></p>`,
    `</section>`,
    adSlot("top"),
    `<section class="section"><div class="section-head"><h2>Steam Sale Schedule 2026–2027</h2></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Event</th><th>Type</th><th>Dates (UTC)</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table></div></section>`,
    deals.deals.length ? `<section class="section"><div class="section-head"><h2>Live Steam &amp; PC Deals Right Now</h2><a href="/deals">All ${deals.deals.length} deals →</a></div><div class="grid">${deals.deals.slice(0, 8).map(dealCard).join("")}</div></section>` : "",
    adSlot("infeed"),
    alertsCta(),
  ].join("\n");

  return layout({
    title: "Next Steam Sale Countdown & Official 2026–2027 Schedule | LootDrop",
    description: `Live countdown to the next Steam Sale (${targetEvent.name}) plus the full 2026–2027 Steam Seasonal Sale & Next Fest calendar and ${deals.deals.length} live PC deals.`,
    path: "/steam-sale-countdown",
    origin,
    active: "deals",
    body,
    ld: [{
      "@context": "https://schema.org",
      "@type": "Event",
      name: targetEvent.name,
      startDate: targetEvent.startIso,
      endDate: targetEvent.endIso,
      eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
      location: { "@type": "VirtualLocation", url: "https://store.steampowered.com/" },
      organizer: { "@type": "Organization", name: "Valve / Steam", url: "https://store.steampowered.com/" },
    }],
  });
}

// ---------- 6. Free In-Game Loot & Twitch Drops (/drops) ----------
function dropPlatformTokens(d: LootDropItem): string {
  const raw = (d.platforms.join(" ") + " " + d.title + " " + d.description).toLowerCase();
  const out = new Set<string>();
  if (/steam/.test(raw)) out.add("steam");
  if (/pc|windows|epic|gog|itch|ubisoft|ea/.test(raw)) out.add("pc");
  if (/playstation|ps4|ps5|psn/.test(raw)) out.add("playstation");
  if (/xbox/.test(raw)) out.add("xbox");
  if (/android|ios|mobile/.test(raw)) out.add("mobile");
  if (/twitch|prime|drop/.test(raw)) out.add("twitch");
  if (!out.size) out.add("pc");
  return Array.from(out).join(" ");
}

function dropCard(d: LootDropItem): string {
  const ends = d.endDate
    ? `<span class="ends" data-ends="${esc(d.endDate)}">${esc(fmtDate(d.endDate))}</span>`
    : "";
  const badges = d.platforms.slice(0, 3).map((p) => `<span class="badge">${esc(p)}</span>`).join("");
  return `<article class="card" data-group="${esc(dropPlatformTokens(d))}">` +
    `<div class="thumb">${imgTag(d.image, `${displayTitle(d.title)} free loot`, 'loading="lazy" decoding="async" width="460" height="215"')}</div>` +
    `<div class="card-body">` +
    `<div class="store-line"><span class="store-name">${esc(d.kind || "In-Game Loot")}</span>${d.users > 0 ? `<span class="ends">${fmtNum(d.users)} claimed</span>` : ""}</div>` +
    `<h3>${esc(displayTitle(d.title))}</h3>` +
    `${d.description ? `<p class="rec-desc">${esc(d.description)}</p>` : ""}` +
    `<div class="badges">${badges}</div>` +
    `<div class="price-row"><div class="price">${d.worth ? `<s>${esc(d.worth)}</s>` : ""}<span class="free">FREE LOOT</span></div>${ends}</div>` +
    `<a class="btn btn-claim" href="${esc(d.url)}" target="_blank" rel="nofollow noopener">Claim Loot</a>` +
    `</div></article>`;
}


function twitchCard(c: TwitchDropCampaign): string {
  const ends = c.endAt ? `<span class="ends" data-ends="${esc(c.endAt)}">${esc(fmtDate(c.endAt))}</span>` : "";
  const rewardText = c.rewards.length ? c.rewards.slice(0, 3).join(", ") + (c.rewardCount > 3 ? ` +${c.rewardCount - 3} more` : "") : `${c.rewardCount} reward${c.rewardCount === 1 ? "" : "s"}`;
  const watch = c.watchMinutes ? `<span class="badge">Watch ${c.watchMinutes >= 60 && c.watchMinutes % 60 === 0 ? `${c.watchMinutes / 60} hr` : `${c.watchMinutes} min`}${c.rewardCount > 1 ? "+" : ""}</span>` : "";
  const link = c.accountLinkUrl && !/^https:\/\/(www\.)?twitch\.tv\/?$/i.test(c.accountLinkUrl)
    ? `<a class="twitch-link" href="${esc(c.accountLinkUrl)}" target="_blank" rel="nofollow noopener">Link account ↗</a>`
    : "";
  return `<article class="card twitch-card">` +
    `<div class="thumb twitch-thumb">${imgTag(c.image, `${c.game} Twitch Drops`, 'loading="lazy" decoding="async" width="460" height="215"', c.boxArt)}<span class="off-deal twitch-badge">TWITCH DROPS</span></div>` +
    `<div class="card-body">` +
    `<div class="store-line"><span class="store-name">${esc(displayTitle(c.game))}</span>${ends}</div>` +
    `<h3>${esc(c.campaign)}</h3>` +
    `<p class="rec-desc">${esc(rewardText)}</p>` +
    `<div class="badges">${watch}<span class="badge">${c.rewardCount} reward${c.rewardCount === 1 ? "" : "s"}</span></div>` +
    `<div class="twitch-actions"><a class="btn btn-claim" href="${esc(c.watchUrl)}" target="_blank" rel="nofollow noopener">Watch on Twitch</a>${link}</div>` +
    `</div></article>`;
}

export function dropsPage(data: LootDropsResult, origin: string, twitch?: TwitchDropsResult): string {
  const filters: [string, string][] = [
    ["pc", "PC"],
    ["steam", "Steam"],
    ["playstation", "PlayStation"],
    ["xbox", "Xbox"],
    ["mobile", "Mobile"],
    ["twitch", "Twitch / Prime"],
  ];
  const count = (k: string) => data.items.filter((i) => dropPlatformTokens(i).split(" ").includes(k)).length;
  const chips = [`<button class="chip on" data-filter="all" aria-pressed="true">All <small>${data.items.length}</small></button>`]
    .concat(filters.filter(([k]) => count(k) > 0).map(([k, label]) => `<button class="chip" data-filter="${k}" aria-pressed="false">${label} <small>${count(k)}</small></button>`))
    .join("");

  const tc = twitch?.campaigns ?? [];
  const now = Date.now();
  const liveTwitch = tc.filter((c) => !c.endAt || Date.parse(c.endAt) > now);
  const twitchGames = new Set(liveTwitch.map((c) => c.game.toLowerCase())).size;
  const twitchSection = liveTwitch.length
    ? `<section class="section twitch-section" id="twitch-drops"><div class="section-head"><h2>Active Twitch Drops</h2><a class="view-all" href="https://www.twitch.tv/drops/inventory" target="_blank" rel="nofollow noopener">Twitch inventory →</a></div>` +
      `<p class="section-intro"><b>${liveTwitch.length}</b> active Twitch Drops campaigns across <b>${twitchGames}</b> games. Link your game account, watch a drops-enabled stream, and claim the rewards. Synced every 2 hours.</p>` +
      `<div class="grid twitch-grid">${liveTwitch.map(twitchCard).join("")}</div></section>`
    : `<section class="section twitch-section" id="twitch-drops"><div class="section-head"><h2>Active Twitch Drops</h2></div><div class="notice">Twitch Drops campaigns are refreshing — check back in a few minutes.</div></section>`;

  const body = [
    `<div class="page-head"><div><h1>Free In-Game Loot, DLC &amp; Drops</h1><p class="sub">Claim active free skins, DLC packs, cosmetics, bundles, and platform/Twitch drops across PC, Steam, PlayStation, Xbox, and Mobile. Auto-synced every 2 hours.</p></div><div class="meta">${liveTwitch.length} Twitch Drops · ${data.items.length} loot giveaways · Updated ${esc(utcStamp(twitch?.fetchedAt || data.fetchedAt))}</div></div>`,
    `<div class="hub-pills" aria-label="Loot hubs"><a class="hub-pill on" href="/drops">Free Loot &amp; Drops</a><a class="hub-pill" href="/free-games">Full Free Games</a><a class="hub-pill" href="/codes">Redeem Codes</a><a class="hub-pill" href="/videos">Gaming Trailers</a></div>`,
    adSlot("top"),
    twitchSection,
    `<section class="section"><div class="section-head"><h2>Free In-Game Loot &amp; DLC Giveaways</h2></div></section>`,
    `<div class="filters" role="group" aria-label="Filter loot by platform">${chips}</div>`,
    data.items.length
      ? `<div class="grid" id="free-grid">${data.items.map(dropCard).join("")}</div>`
      : `<div class="notice">No active loot drops right now — check back in 2 hours or browse <a href="/codes">active redeem codes</a>.</div>`,
    `<p class="meta hidden" id="filter-empty">No loot drops for this platform right now.</p>`,
    adSlot("infeed"),
    alertsCta(),
  ].join("\n");

  return layout({
    title: `Free In-Game Loot, DLC & Twitch Drops (${data.items.length} Active) | LootDrop`,
    description: `Claim ${data.items.length} active free in-game loot drops, skins, DLC packs, and cosmetic bundles for Steam, PC, PlayStation, Xbox, and Mobile. Updated every 2 hours.`,
    path: "/drops",
    origin,
    active: "drops",
    body,
    ld: [{
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: "Free In-Game Loot & Drops",
      numberOfItems: data.items.length,
      itemListElement: data.items.slice(0, 20).map((d, i) => ({ "@type": "ListItem", position: i + 1, name: d.title, url: d.url })),
    }],
  });
}

// ---------- 7. Official YouTube Gaming Trailers (/videos) ----------
function videoCard(v: VideoItem): string {
  return `<article class="card video-card" data-group="${esc(v.channel.toLowerCase())}">` +
    `<div class="thumb video-thumb" data-yt-play="${esc(v.videoId)}" data-yt-title="${esc(v.title)}" role="button" tabindex="0" aria-label="Play ${esc(v.title)}">` +
    `${imgTag(v.thumb, v.title, 'loading="lazy" decoding="async" width="480" height="360"', v.thumbFallback)}` +
    `<span class="play-badge" aria-hidden="true">▶</span>` +
    `</div>` +
    `<div class="card-body">` +
    `<div class="store-line"><span class="store-name">${esc(v.channel)}</span><span class="ends">${esc(fmtDate(v.published))}</span></div>` +
    `<h3><a class="claim-link" href="${esc(v.url)}" target="_blank" rel="nofollow noopener">${esc(v.title)}</a></h3>` +
    `<div style="margin-top:auto;padding-top:6px"><a class="btn btn-ghost" href="${esc(v.url)}" target="_blank" rel="nofollow noopener">Watch on YouTube ↗</a></div>` +
    `</div></article>`;
}

export function videosPage(data: VideosResult, origin: string): string {
  const chips = [`<button class="chip on" data-filter="all" aria-pressed="true">All <small>${data.items.length}</small></button>`]
    .concat(data.channels.map((ch) => {
      const cnt = data.items.filter((v) => v.channel === ch).length;
      return `<button class="chip" data-filter="${esc(ch.toLowerCase())}" aria-pressed="false">${esc(ch)} <small>${cnt}</small></button>`;
    }))
    .join("");

  const body = [
    `<div class="page-head"><div><h1>Official Gaming Trailers &amp; Gameplay Videos</h1><p class="sub">Latest official game trailers, reveal showcases, and gameplay updates from PlayStation, Xbox, IGN, Nintendo, and GameSpot — click any thumbnail to play inline.</p></div><div class="meta">${data.items.length} videos · Updated ${esc(utcStamp(data.fetchedAt))}</div></div>`,
    `<div class="hub-pills" aria-label="Discovery hubs"><a class="hub-pill on" href="/videos">Gaming Trailers</a><a class="hub-pill" href="/free-games">Free Games</a><a class="hub-pill" href="/drops">Free Loot &amp; Drops</a><a class="hub-pill" href="/deals">Big Steam Deals</a></div>`,
    adSlot("top"),
    `<div class="filters" role="group" aria-label="Filter videos by channel">${chips}</div>`,
    data.items.length
      ? `<div class="grid" id="free-grid">${data.items.map(videoCard).join("")}</div>`
      : `<div class="notice">Video feed is refreshing — check back in a few minutes or explore <a href="/free-games">free games today</a>.</div>`,
    `<p class="meta hidden" id="filter-empty">No videos from this channel right now.</p>`,
    adSlot("infeed"),
    alertsCta(),
  ].join("\n");

  return layout({
    title: `Latest Official Gaming Trailers & Gameplay Videos (${data.items.length} New) | LootDrop`,
    description: `Watch the latest ${data.items.length} official game trailers and gameplay showcases from PlayStation, Xbox, IGN, Nintendo, and GameSpot. Auto-updated every 2 hours.`,
    path: "/videos",
    origin,
    active: "videos",
    body,
    ld: [{
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: "Official Gaming Trailers & Gameplay Videos",
      numberOfItems: data.items.length,
      itemListElement: data.items.slice(0, 15).map((v, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: v.title,
        url: v.url,
      })),
    }],
  });
}
