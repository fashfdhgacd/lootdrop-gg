#!/usr/bin/env node
/**
 * LootDrop Rentry.co auto-poster — GitHub Actions .github/workflows/post-rentry.yml
 *
 * No account needed; completely isolated from any other site. One run = ONE public English Markdown
 * gaming roundup, rotating themes: Free PC & Console Games -> Best Steam & PC Game Deals ->
 * Roblox & Gacha Redeem Codes -> Twitch Drops. Data comes only from public https://lootdrop.web.id
 * pages/JSON. Every lootdrop.web.id link is checked for HTTP 200 and tagged
 * utm_source=rentry&utm_medium=referral&utm_campaign=organic. The page edit code returned by Rentry
 * is never logged or stored.
 *
 *   node scripts/post-rentry.mjs --dry-run [--theme=free|deals|codes|drops]
 *   node scripts/post-rentry.mjs
 */
import {
  UA, assertClean, buildTheme, emptyState, minItems, normalizeState, pickItems, readJson,
  recordPost, renderMarkdown, saveState, themeForRun, verifyLootdropLinks,
} from "./lib/lootdrop-roundup.mjs";

const RENTRY = process.env.RENTRY_ORIGIN || "https://rentry.co";
const SOURCE = "rentry";
const STATE = new URL("../data/rentry-posted.json", import.meta.url);
const DRY = process.argv.includes("--dry-run");

function cookiesFrom(res, jar) {
  const list = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  for (const c of list) {
    const [kv] = c.split(";");
    const i = kv.indexOf("=");
    if (i > 0) jar.set(kv.slice(0, i).trim(), kv.slice(i + 1).trim());
  }
}

async function rentrySession() {
  const jar = new Map();
  const res = await fetch(`${RENTRY}/`, { headers: { "user-agent": UA } });
  if (!res.ok) throw new Error(`rentry.co GET -> HTTP ${res.status}`);
  cookiesFrom(res, jar);
  const html = await res.text();
  const csrf = jar.get("csrftoken") || (html.match(/name="csrfmiddlewaretoken" value="([^"]+)"/) || [])[1];
  if (!csrf) throw new Error("rentry.co: csrftoken not found");
  return { jar, csrf };
}

async function rentryCreate(text, session) {
  const res = await fetch(`${RENTRY}/api/new`, {
    method: "POST",
    headers: {
      "user-agent": UA,
      referer: `${RENTRY}/`,
      "content-type": "application/x-www-form-urlencoded",
      cookie: [...session.jar.entries()].map(([k, v]) => `${k}=${v}`).join("; "),
    },
    body: new URLSearchParams({ csrfmiddlewaretoken: session.csrf, text }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || String(data.status) !== "200" || !data.url) {
    throw new Error(`rentry /api/new -> HTTP ${res.status} ${JSON.stringify({ ...data, edit_code: data.edit_code ? "***" : undefined }).slice(0, 300)}`);
  }
  return data;
}

async function verifyPublished(url) {
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": UA } });
      const html = await r.text();
      const links = (html.match(/href="https:\/\/lootdrop\.web\.id[^"]*utm_source=rentry[^"]*"/g) || []).length;
      console.log(`Check ${url}: HTTP ${r.status}, lootdrop links with utm_source=rentry: ${links}`);
      if (r.status === 200 && links > 0) return true;
    } catch (e) {
      console.warn(`Check failed: ${e.message}`);
    }
    await new Promise((r) => setTimeout(r, 3000 * i));
  }
  return false;
}

async function main() {
  const now = new Date();
  const state = normalizeState(await readJson(STATE, emptyState()));
  const theme = themeForRun(state);
  const roundup = await buildTheme(theme, now);
  const { picked, fresh, repeated } = pickItems(roundup, state);
  const { hubs, items, homeOk, checked } = await verifyLootdropLinks(roundup, picked);
  console.log(`Theme: ${theme} · live items: ${roundup.items.length} · fresh: ${fresh} · repeats: ${repeated} · picked: ${items.length} · hubs live: ${hubs.length} · links checked: ${checked} · homepage 200: ${homeOk}`);
  if (!homeOk) throw new Error("https://lootdrop.web.id/ is not HTTP 200; not posting.");
  if (items.length < minItems(theme)) {
    console.log(`SKIP: only ${items.length} live items for theme ${theme}. Nothing posted.`);
    return 0;
  }
  const previous = state.posts.filter((p) => p.url).slice(-5).reverse().map((p) => ({ url: p.url, title: p.title }));
  const body = renderMarkdown(roundup, items, hubs, SOURCE, previous);
  assertClean(body, ["lootdrop.web.id", "rentry.co"]);
  console.log(`Page: ${roundup.title} (${items.length} items)`);
  for (const it of items) console.log(`  - ${it.title}${it.meta ? ` — ${it.meta}` : ""}${it.codes ? ` [${it.codes.length} codes]` : ""}`);
  if (DRY) {
    console.log("=== DRY RUN (nothing posted) ===");
    console.log(body);
    return 0;
  }
  const session = await rentrySession();
  const created = await rentryCreate(body, session);
  const url = created.url.startsWith("http") ? created.url : `${RENTRY}/${created.url_short || created.url}`;
  recordPost(state, { at: now.toISOString(), theme, url, title: roundup.title, keys: items.map((i) => i.key) });
  await saveState(STATE, state);
  console.log(`Posted: ${url}`);
  return (await verifyPublished(url)) ? 0 : 1;
}

main().then(
  (c) => process.exit(c),
  (e) => {
    console.error(`FAILED: ${e.message}`);
    process.exit(1);
  },
);
