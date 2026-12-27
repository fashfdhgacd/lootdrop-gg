// Static informational pages: /about and /privacy.
import { layout } from "./pages";

export function aboutPage(origin: string): string {
  const body = `
<div class="page-head"><div><h1>About LootDrop</h1><p class="sub">An English gaming portal for free games, PC deals, redeem codes and short daily challenges.</p></div></div>
<section class="section"><div class="side-box prose-box">
<h2>What LootDrop does</h2>
<p>LootDrop collects time-limited free games, big PC and Steam discounts, free in-game loot and Twitch drops, and redeem codes for popular games in one place. The lists refresh automatically every 2 hours, so you can check once a day and claim what is still available.</p>
<h2>Where the information comes from</h2>
<ul>
<li><a href="/free-games">Free games</a> come from public giveaway listings (GamerPower) and the Epic Games Store. Claim buttons link to the official store or the giveaway listing.</li>
<li><a href="/deals">Deals</a> come from CheapShark price comparisons across PC stores, or from the Steam Store's own specials list when CheapShark is unavailable. If no source has updated recently, deals are hidden instead of showing old prices.</li>
<li><a href="/codes">Redeem codes</a> are copied from public community code trackers and labelled "Community-listed". LootDrop does not redeem codes itself and never publishes made-up codes.</li>
<li><a href="/videos">Videos</a> are official trailers from publishers' and gaming outlets' YouTube channels, and <a href="/news">news</a> links to the original articles.</li>
</ul>
<h2>Prices and availability</h2>
<p>Store prices, discounts and code validity can change or differ by region. Always check the store or game page before you buy or redeem. Game names and artwork belong to their owners.</p>
<h2>Daily games</h2>
<p>The <a href="/daily">Daily</a> section has three small browser games: an emoji game guesser, a reaction speed test and gaming trivia. Streaks are saved only in your own browser.</p>
<p>See the <a href="/privacy">Privacy Policy</a> for how visits are counted.</p>
</div></section>`;
  return layout({
    title: "About LootDrop — Free Games, Deals & Redeem Codes",
    description: "What LootDrop is, where its free game, deal and redeem code listings come from, and how often they are updated.",
    path: "/about",
    origin,
    active: "",
    body,
  });
}

export function privacyPage(origin: string): string {
  const body = `
<div class="page-head"><div><h1>Privacy Policy</h1><p class="sub">What LootDrop stores when you visit, and why.</p></div><div class="meta">Last updated Dec 27, 2026</div></div>
<section class="section"><div class="side-box prose-box">
<h2>No accounts</h2>
<p>LootDrop has no visitor accounts and does not ask you for your name or email address.</p>
<h2>Visit statistics</h2>
<p>To see how the site is used, each public page sends a small, cookieless signal to LootDrop's own server when it loads, and when you copy a code, open a deal, or play a daily game. The server records the page path, the site that referred you (grouped, for example "Google"), your country, whether you use a mobile or desktop browser, the time, and the type of action.</p>
<p>To count unique visitors, the server creates a short anonymized code from the date, your IP address and your browser's user agent. The code changes every day, and your IP address itself is not stored. Detailed records are deleted after 30 days; daily totals may be kept longer. Automated browsers and bots are not counted.</p>
<h2>Storage in your browser</h2>
<p>Daily game streaks and practice progress are saved in your browser's local storage. This stays on your device and is not sent to LootDrop. You can clear it with your browser's site-data settings.</p>
<h2>Advertising</h2>
<p>LootDrop shows ads from Monetag on public pages. Monetag and its partners may use cookies or similar technologies and process technical data such as your IP address and browser information to deliver and measure ads.</p>
<h2>Hosting and outside links</h2>
<p>LootDrop runs on Cloudflare, which processes requests to deliver and protect the site. Pages link to game stores and other websites, and embedded trailers load from YouTube when you press play. Those sites have their own privacy policies.</p>
<h2>Owner panel</h2>
<p>The owner-only panel at /pemilik uses a login cookie. It is not used for visitors.</p>
<p>Learn more <a href="/about">about LootDrop</a>.</p>
</div></section>`;
  return layout({
    title: "Privacy Policy | LootDrop",
    description: "How LootDrop counts visits without cookies, what is stored in your browser, and how advertising on the site works.",
    path: "/privacy",
    origin,
    active: "",
    body,
  });
}
