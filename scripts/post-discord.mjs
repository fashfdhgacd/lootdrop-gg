#!/usr/bin/env node
/**
 * LootDrop Discord webhook poster — .github/workflows/post-discord.yml (3x/day).
 * Env LOOTDROP_DISCORD_WEBHOOK (never logged). Missing -> SKIP (exit 0).
 * One rich embed per run, rotating Free Games -> Top Deals -> Active Redeem Codes -> Twitch Drops.
 *   node scripts/post-discord.mjs --dry-run [--theme=free|deals|codes|drops]
 */
import { assertClean, emptyState, normalizeState, readJson, recordPost, saveState } from "./lib/lootdrop-roundup.mjs";
import { EMOJI, HUB_LABELS, itemPath, prepare, socialUrl } from "./lib/social-roundup.mjs";

const SOURCE = "discord";
const STATE = new URL("../data/discord-posted.json", import.meta.url);
const DRY = process.argv.includes("--dry-run");
const md = (s) => String(s).replace(/([\\*_~`|[\]()>])/g, "\\$1");

export function buildPayload(prep) {
  const { theme, roundup, items } = prep;
  const lines = items.slice(0, 8).map((it) => {
    const codes = it.codes?.length ? `\n  ${it.codes.slice(0, 3).map((c) => "`" + c.code + "`").join(" ")}` : "";
    return `• **[${md(it.title)}](${socialUrl(itemPath(roundup, it), SOURCE)})**${it.meta ? ` — ${md(it.meta)}` : ""}${codes}`;
  });
  const hub = socialUrl(roundup.hubs[0]?.path || "/", SOURCE);
  const description = [roundup.intro, "", ...lines, "", `👉 **[See all ${HUB_LABELS[theme]} on LootDrop](${hub})**`].join("\n").slice(0, 4000);
  return {
    username: "LootDrop Deals Bot",
    allowed_mentions: { parse: [] },
    embeds: [{
      title: `${EMOJI[theme]} ${roundup.title}`.slice(0, 256),
      url: hub,
      color: 0x2563eb,
      description,
      footer: { text: "lootdrop.web.id • Updated every 2 hours" },
      timestamp: new Date().toISOString(),
    }],
  };
}

async function main() {
  const hook = String(process.env.LOOTDROP_DISCORD_WEBHOOK || "").trim();
  if (!DRY && !hook) {
    console.log("SKIP: LOOTDROP_DISCORD_WEBHOOK is not set. Nothing posted.");
    return 0;
  }
  const state = normalizeState(await readJson(STATE, emptyState()));
  const prep = await prepare(state);
  if (!prep) return 0;
  const payload = buildPayload(prep);
  assertClean(JSON.stringify(payload), ["lootdrop.web.id"]);
  if (DRY) {
    console.log("=== DRY RUN (nothing sent) ===\n" + JSON.stringify(payload, null, 2));
    return 0;
  }
  if (!/^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//.test(hook)) throw new Error("LOOTDROP_DISCORD_WEBHOOK is not a Discord webhook URL");
  const res = await fetch(`${hook}?wait=true`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Discord webhook -> HTTP ${res.status} ${JSON.stringify(data).slice(0, 200)}`);
  recordPost(state, { at: new Date().toISOString(), theme: prep.theme, message: data.id, title: prep.roundup.title, keys: prep.items.slice(0, 8).map((i) => i.key) });
  await saveState(STATE, state);
  console.log(`Posted Discord message ${data.id} (${prep.theme}).`);
  return 0;
}

main().then((c) => process.exit(c), (e) => { console.error(`FAILED: ${e.message}`); process.exit(1); });
