/**
 * Shared selection for the LootDrop social posters (Nostr, Discord, Bluesky).
 * Reuses lootdrop-roundup.mjs (public https://lootdrop.web.id pages only, gaming only) and tags
 * links with utm_source=<source>&utm_medium=social&utm_campaign=organic.
 */
import { ORIGIN, buildTheme, minItems, pickItems, themeForRun, verifyLootdropLinks } from "./lootdrop-roundup.mjs";

export const HUB_LABELS = {
  free: "Free Games",
  deals: "Top Deals",
  codes: "Active Redeem Codes",
  drops: "Twitch Drops",
};
export const EMOJI = { free: "🎮", deals: "💸", codes: "🎁", drops: "📺" };

export function socialUrl(path, source) {
  const u = new URL(path || "/", ORIGIN);
  u.searchParams.set("utm_source", source);
  u.searchParams.set("utm_medium", "social");
  u.searchParams.set("utm_campaign", "organic");
  return u.toString();
}

/** Link for one item: its own page when it has one, else the theme's main hub. */
export function itemPath(roundup, it) {
  return it.path || roundup.hubs[0]?.path || "/";
}

/** Theme for this run + live, link-checked items. Returns null (with a log line) when too few items. */
export async function prepare(state, now = new Date()) {
  const theme = themeForRun(state);
  const roundup = await buildTheme(theme, now);
  const { picked, fresh, repeated } = pickItems(roundup, state);
  const { hubs, items, homeOk, checked } = await verifyLootdropLinks(roundup, picked);
  console.log(`Theme: ${theme} · live items: ${roundup.items.length} · fresh: ${fresh} · repeats: ${repeated} · picked: ${items.length} · hubs live: ${hubs.length} · links checked: ${checked} · homepage 200: ${homeOk}`);
  if (!homeOk) throw new Error("https://lootdrop.web.id/ is not HTTP 200; not posting.");
  if (items.length < minItems(theme)) {
    console.log(`SKIP: only ${items.length} live items for theme ${theme}. Nothing posted.`);
    return null;
  }
  return { theme, roundup: { ...roundup, hubs: hubs.length ? hubs : roundup.hubs }, items };
}
