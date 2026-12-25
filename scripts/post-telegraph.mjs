#!/usr/bin/env node
/**
 * LootDrop Telegraph (telegra.ph) auto-poster — GitHub Actions .github/workflows/post-telegraph.yml
 *
 * Dedicated clean gaming account "LootDrop" / "LootDrop Gaming Deals" (token in the GitHub Actions
 * secret LOOTDROP_TELEGRAPH_TOKEN; never logged or committed). 100% separate from any other site.
 * One run = ONE English gaming roundup, rotating themes:
 *   Free PC & Console Games -> Best Steam & PC Game Deals -> Roblox & Gacha Redeem Codes -> Twitch Drops.
 * Data comes only from public https://lootdrop.web.id pages/JSON. Every lootdrop.web.id link is
 * checked for HTTP 200 and tagged utm_source=telegraph&utm_medium=referral&utm_campaign=organic.
 *
 *   node scripts/post-telegraph.mjs --dry-run [--theme=free|deals|codes|drops]
 *   node scripts/post-telegraph.mjs
 */
import {
  ORIGIN, UA, assertClean, buildTheme, emptyState, minItems, normalizeState, pickItems, readJson,
  recordPost, renderTelegraph, saveState, themeForRun, verifyLootdropLinks,
} from "./lib/lootdrop-roundup.mjs";

const API = process.env.TELEGRAPH_API || "https://api.telegra.ph";
const SOURCE = "telegraph";
const STATE = new URL("../data/telegraph-posted.json", import.meta.url);
const DRY = process.argv.includes("--dry-run");
const AUTHOR_NAME = "LootDrop Gaming Deals";
const AUTHOR_URL = ORIGIN;

async function call(method, fields) {
  const res = await fetch(`${API}/${method}`, {
    method: "POST",
    headers: { "user-agent": UA, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(`Telegraph ${method}: ${String(data?.error || `HTTP ${res.status}`)}`);
  return data.result;
}

async function verifyPublished(url) {
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": UA } });
      const html = await r.text();
      const links = (html.match(/href="https:\/\/lootdrop\.web\.id[^"]*utm_source=telegraph[^"]*"/g) || []).length;
      console.log(`Check ${url}: HTTP ${r.status}, lootdrop links with utm_source=telegraph: ${links}`);
      if (r.status === 200 && links > 0) return true;
    } catch (e) {
      console.warn(`Check failed: ${e.message}`);
    }
    await new Promise((r) => setTimeout(r, 3000 * i));
  }
  return false;
}

async function main() {
  const token = (process.env.LOOTDROP_TELEGRAPH_TOKEN || "").trim();
  if (!token && !DRY) {
    console.log("SKIP: LOOTDROP_TELEGRAPH_TOKEN is not set. Nothing posted.");
    return 0;
  }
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
  const content = renderTelegraph(roundup, items, hubs, SOURCE, previous);
  assertClean(JSON.stringify(content) + roundup.title, ["lootdrop.web.id", "telegra.ph"]);
  console.log(`Page: ${roundup.title} (${items.length} items)`);
  for (const it of items) console.log(`  - ${it.title}${it.meta ? ` — ${it.meta}` : ""}${it.codes ? ` [${it.codes.length} codes]` : ""}`);
  if (DRY) {
    console.log("=== DRY RUN (nothing posted) ===");
    console.log(JSON.stringify(content, null, 1));
    return 0;
  }
  const created = await call("createPage", {
    access_token: token,
    title: roundup.title,
    author_name: AUTHOR_NAME,
    author_url: AUTHOR_URL,
    content: JSON.stringify(content),
    return_content: "false",
  });
  recordPost(state, { at: now.toISOString(), theme, url: created.url, title: roundup.title, keys: items.map((i) => i.key) });
  await saveState(STATE, state);
  console.log(`Posted: ${created.url}`);
  return (await verifyPublished(created.url)) ? 0 : 1;
}

main().then(
  (c) => process.exit(c),
  (e) => {
    console.error(`FAILED: ${e.message}`);
    process.exit(1);
  },
);
