#!/usr/bin/env node
/**
 * LootDrop Bluesky poster — .github/workflows/post-bluesky.yml (2x/day).
 * Env LOOTDROP_BLUESKY_HANDLE + LOOTDROP_BLUESKY_APP_PASSWORD (never logged). Missing -> SKIP (exit 0).
 * One post (<300 graphemes) per run with 1–2 top items + hub link, UTF-8 byte-indexed facets for links and tags.
 *   node scripts/post-bluesky.mjs --dry-run [--theme=free|deals|codes|drops]
 */
import { assertClean, emptyState, normalizeState, readJson, recordPost, saveState } from "./lib/lootdrop-roundup.mjs";
import { EMOJI, HUB_LABELS, itemPath, prepare, socialUrl } from "./lib/social-roundup.mjs";

const SOURCE = "bluesky";
const PDS = process.env.LOOTDROP_BLUESKY_PDS || "https://bsky.social";
const STATE = new URL("../data/bluesky-posted.json", import.meta.url);
const DRY = process.argv.includes("--dry-run");
const TAGS = { free: ["FreeGames", "Gaming"], deals: ["SteamDeals", "FreeGames"], codes: ["RobloxCodes", "Gaming"], drops: ["TwitchDrops", "FreeGames"] };
const enc = new TextEncoder();
const bytes = (s) => enc.encode(s).length;
export const graphemes = (s) => [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(s)].length;
const shortUrl = (u) => { const x = new URL(u); return (x.host + x.pathname).replace(/\/$/, ""); };

/** Builds { text, facets } from parts: strings, {link}, {tag}. */
function compose(parts) {
  let text = "";
  const facets = [];
  for (const p of parts) {
    if (typeof p === "string") { text += p; continue; }
    const label = p.link ? shortUrl(p.link) : `#${p.tag}`;
    const start = bytes(text);
    text += label;
    const feature = p.link ? { $type: "app.bsky.richtext.facet#link", uri: p.link } : { $type: "app.bsky.richtext.facet#tag", tag: p.tag };
    facets.push({ index: { byteStart: start, byteEnd: start + bytes(label) }, features: [feature] });
  }
  return { text, facets };
}

export function buildPost(prep, count = 2) {
  const { theme, roundup, items } = prep;
  const short = { free: "Free games to claim today", deals: "Top Steam & PC deals today", codes: "Working redeem codes today", drops: "Active Twitch Drops today" }[theme];
  for (let n = count; n >= 1; n--) {
    for (const cut of [90, 60, 40]) {
      const parts = [`${EMOJI[theme]} ${short}:\n`];
      for (const it of items.slice(0, n)) {
        const t = it.title.length > cut ? it.title.slice(0, cut - 1) + "…" : it.title;
        parts.push(`\n• ${t}`);
        if (it.path) parts.push(" ", { link: socialUrl(it.path, SOURCE) });
      }
      parts.push(`\n\nAll ${HUB_LABELS[theme]}: `, { link: socialUrl(roundup.hubs[0]?.path || "/", SOURCE) }, "\n\n");
      const tags = [...new Set([...TAGS[theme], "FreeGames", "SteamDeals", "RobloxCodes", "TwitchDrops"])];
      tags.forEach((t, i) => parts.push(i ? " " : "", { tag: t }));
      const post = compose(parts);
      if (graphemes(post.text) <= 290) return post;
    }
  }
  throw new Error("could not fit post under 300 graphemes");
}

async function xrpc(method, body, jwt) {
  const res = await fetch(`${PDS}/xrpc/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(jwt ? { authorization: `Bearer ${jwt}` } : {}) },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} -> HTTP ${res.status} ${data.error || ""} ${String(data.message || "").slice(0, 150)}`);
  return data;
}

async function main() {
  const handle = String(process.env.LOOTDROP_BLUESKY_HANDLE || "").trim();
  const pass = String(process.env.LOOTDROP_BLUESKY_APP_PASSWORD || "").trim();
  if (!DRY && (!handle || !pass)) {
    console.log("SKIP: LOOTDROP_BLUESKY_HANDLE / LOOTDROP_BLUESKY_APP_PASSWORD not set. Nothing posted.");
    return 0;
  }
  const state = normalizeState(await readJson(STATE, emptyState()));
  const prep = await prepare(state);
  if (!prep) return 0;
  const post = buildPost(prep);
  assertClean(post.text + JSON.stringify(post.facets), ["lootdrop.web.id"]);
  console.log(`Graphemes: ${graphemes(post.text)} · facets: ${post.facets.length}`);
  if (DRY) {
    console.log("=== DRY RUN (nothing sent) ===\n" + post.text + "\n" + JSON.stringify(post.facets));
    return 0;
  }
  const session = await xrpc("com.atproto.server.createSession", { identifier: handle, password: pass });
  const rec = await xrpc("com.atproto.repo.createRecord", {
    repo: session.did,
    collection: "app.bsky.feed.post",
    record: { $type: "app.bsky.feed.post", text: post.text, facets: post.facets, langs: ["en"], createdAt: new Date().toISOString() },
  }, session.accessJwt);
  const rkey = String(rec.uri).split("/").pop();
  const url = `https://bsky.app/profile/${session.handle}/post/${rkey}`;
  recordPost(state, { at: new Date().toISOString(), theme: prep.theme, url, title: prep.roundup.title, keys: prep.items.slice(0, 2).map((i) => i.key) });
  await saveState(STATE, state);
  console.log(`Posted: ${url}`);
  return 0;
}

main().then((c) => process.exit(c), (e) => { console.error(`FAILED: ${e.message}`); process.exit(1); });
