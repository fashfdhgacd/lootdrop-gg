#!/usr/bin/env node
/**
 * LootDrop Nostr auto-poster — .github/workflows/post-nostr.yml (2x/day).
 * Dedicated LootDrop identity (env LOOTDROP_NOSTR_PRIVATE_KEY, 64-char hex, never logged).
 * Publishes the profile (kind 0) once, then ONE clean English gaming roundup note (kind 1) per run,
 * rotating Free Games -> Top Deals -> Redeem Codes -> Twitch Drops, to several public relays.
 *   node scripts/post-nostr.mjs --dry-run [--theme=free|deals|codes|drops]
 */
import { assertClean, emptyState, normalizeState, readJson, recordPost, saveState } from "./lib/lootdrop-roundup.mjs";
import { EMOJI, HUB_LABELS, itemPath, prepare, socialUrl } from "./lib/social-roundup.mjs";
import { createHash } from "node:crypto";
import { npub, publicKey, signEvent } from "./lib/nostr-sign.mjs";

const SOURCE = "nostr";
const STATE = new URL("../data/nostr-posted.json", import.meta.url);
const DRY = process.argv.includes("--dry-run");
export const RELAYS = ["wss://relay.damus.io", "wss://nos.lol", "wss://relay.primal.net", "wss://nostr.mom", "wss://relay.nostr.band"];
export const PROFILE = {
  name: "LootDrop Gaming Deals",
  display_name: "LootDrop Gaming Deals",
  about: "Daily free PC/console games, Steam & Epic deals, working Roblox/gacha redeem codes & Twitch Drops — https://lootdrop.web.id",
  website: "https://lootdrop.web.id",
  bot: true,
};
const HASHTAGS = ["FreeGames", "Gaming", "SteamDeals", "RobloxCodes"];
const profileKey = () => createHash("sha256").update(JSON.stringify(PROFILE)).digest("hex").slice(0, 16);

export function buildNote(prep) {
  const { theme, roundup, items } = prep;
  const L = [`${EMOJI[theme]} ${roundup.title}`, ""];
  for (const it of items.slice(0, 6)) {
    const extra = it.codes?.length ? ` — codes: ${it.codes.slice(0, 3).map((c) => c.code).join(", ")}` : it.meta ? ` — ${it.meta}` : "";
    L.push(`• ${it.title}${extra}`.slice(0, 220));
    if (it.path) L.push(`  ${socialUrl(it.path, SOURCE)}`);
  }
  const hub = socialUrl(roundup.hubs[0]?.path || "/", SOURCE);
  L.push("", `All ${HUB_LABELS[theme]} on LootDrop: ${hub}`, "", HASHTAGS.map((t) => `#${t}`).join(" "));
  const content = L.join("\n");
  return { kind: 1, content, tags: [...HASHTAGS.map((t) => ["t", t.toLowerCase()]), ["r", hub]] };
}

function sendToRelay(url, ev, timeoutMs = 12_000) {
  return new Promise((resolve) => {
    let done = false;
    let ws;
    const finish = (ok, msg) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { ws?.close(); } catch {}
      resolve({ relay: url, ok, msg: String(msg || "").slice(0, 120) });
    };
    const timer = setTimeout(() => finish(false, "timeout"), timeoutMs);
    try {
      ws = new WebSocket(url);
      ws.onopen = () => ws.send(JSON.stringify(["EVENT", ev]));
      ws.onmessage = (m) => {
        try {
          const d = JSON.parse(String(m.data));
          if (d[0] === "OK" && d[1] === ev.id) finish(d[2] === true, d[3]);
        } catch {}
      };
      ws.onerror = () => finish(false, "error");
      ws.onclose = () => finish(false, "closed");
    } catch (e) {
      finish(false, e.message);
    }
  });
}

async function publish(ev) {
  const res = await Promise.all(RELAYS.map((r) => sendToRelay(r, ev)));
  for (const r of res) console.log(`  ${r.ok ? "OK  " : "FAIL"} ${r.relay} ${r.msg}`);
  return res.filter((r) => r.ok).map((r) => r.relay);
}

async function main() {
  const sk = String(process.env.LOOTDROP_NOSTR_PRIVATE_KEY || "").trim();
  if (!DRY && !/^[0-9a-f]{64}$/i.test(sk)) {
    console.log("SKIP: LOOTDROP_NOSTR_PRIVATE_KEY is not set. Nothing posted.");
    return 0;
  }
  const state = normalizeState(await readJson(STATE, emptyState()));
  const prep = await prepare(state);
  if (!prep) return 0;
  const note = buildNote(prep);
  assertClean(note.content, ["lootdrop.web.id"]);
  if (DRY) {
    console.log("=== DRY RUN (nothing sent) ===\n" + note.content + "\nTags: " + JSON.stringify(note.tags));
    return 0;
  }
  console.log(`LootDrop Nostr account: ${npub(publicKey(sk))}`);
  if (state.profile !== profileKey()) {
    const ok = await publish(signEvent({ kind: 0, content: JSON.stringify(PROFILE) }, sk));
    if (ok.length) {
      state.profile = profileKey();
      console.log(`Profile published to ${ok.length} relays.`);
    }
  }
  const ev = signEvent(note, sk);
  console.log(`Event ${ev.id}`);
  const accepted = await publish(ev);
  if (!accepted.length) throw new Error("no relay accepted the note");
  recordPost(state, { at: new Date().toISOString(), theme: prep.theme, event: ev.id, relays: accepted.length, title: prep.roundup.title, keys: prep.items.slice(0, 6).map((i) => i.key) });
  await saveState(STATE, state);
  console.log(`Posted to ${accepted.length}/${RELAYS.length} relays.`);
  return accepted.length >= 2 ? 0 : 1;
}

main().then((c) => process.exit(c), (e) => { console.error(`FAILED: ${e.message}`); process.exit(1); });
