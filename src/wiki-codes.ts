// Wikitext parsers for free, no-auth MediaWiki code pages (Fisch, Dress to Impress, Blox Fruits,
// Wuthering Waves, Cookie Run: Kingdom). Only tables under an "active"/"working"/"limited time"
// heading or caption are treated as active; "expired"/"inactive" tables become the expired list.
import type { CodeEntry } from "./data/codes";

export interface WikiCodesResult {
  active: CodeEntry[];
  expired: CodeEntry[];
  foundActiveTable: boolean;
}

function splitTop(s: string, sep: string): string[] {
  const out: string[] = [];
  let depth = 0, link = 0, cur = "";
  for (let i = 0; i < s.length; i++) {
    const two = s.slice(i, i + 2);
    if (two === "{{") { depth++; cur += two; i++; continue; }
    if (two === "}}") { depth = Math.max(0, depth - 1); cur += two; i++; continue; }
    if (two === "[[") { link++; cur += two; i++; continue; }
    if (two === "]]") { link = Math.max(0, link - 1); cur += two; i++; continue; }
    if (depth === 0 && link === 0 && s.startsWith(sep, i)) { out.push(cur); cur = ""; i += sep.length - 1; continue; }
    cur += s[i];
  }
  out.push(cur);
  return out;
}

function braceBalance(s: string): number {
  let b = 0;
  for (let i = 0; i < s.length - 1; i++) {
    const two = s.slice(i, i + 2);
    if (two === "{{" || two === "[[") { b++; i++; }
    else if (two === "}}" || two === "]]") { b--; i++; }
  }
  return b;
}

function stripAttrs(cell: string): string {
  const c = cell.trim();
  const m = /^((?:[a-zA-Z-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s|]+)\s*)+)\|(?!\|)([\s\S]*)$/.exec(c);
  if (m && !/^\[/.test(c)) return m[2].trim();
  return c;
}

function titleCase(s: string): string {
  return s.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function cleanWiki(s: string): string {
  let t = String(s ?? "");
  t = t.replace(/<!--[\s\S]*?-->/g, "");
  t = t.replace(/<br\s*\/?>/gi, ", ");
  t = t.replace(/<ref[\s\S]*?<\/ref>/gi, "").replace(/<ref[^>]*\/>/gi, "");
  t = t.replace(/\}\}\s*\{\{/g, "}}, {{ ");
  for (let n = 0; n < 8 && /\{\{[^{}]*\}\}/.test(t); n++) {
    t = t.replace(/\{\{([^{}]*)\}\}/g, (_m, inner: string) => {
      const parts = splitTop(inner, "|").map((x) => x.trim());
      const name = parts[0].toLowerCase();
      const pos = parts.slice(1).filter((p) => !/^[a-zA-Z_]+\s*=/.test(p));
      const named: Record<string, string> = {};
      for (const p of parts.slice(1)) {
        const i = p.indexOf("=");
        if (i > 0 && /^[a-zA-Z_]+\s*=/.test(p)) named[p.slice(0, i).trim().toLowerCase()] = p.slice(i + 1).trim();
      }
      if (name === "card list") {
        return (pos[0] || "").split(";").map((x) => {
          const mm = /^(.*?)\*(\d[\d,]*)$/.exec(x.trim());
          return mm ? `${mm[2]} ${mm[1].trim()}` : x.trim();
        }).filter(Boolean).join(", ");
      }
      if (name.startsWith("icon")) {
        const label = titleCase(parts[0].replace(/^icon/i, ""));
        const amt = named.amount || pos.find((p) => /^\d[\d,]*$/.test(p));
        return amt ? `${amt} ${label}` : label;
      }
      if (name === "money") return `$${pos[0] || ""}`;
      if (["none", "na", "n/a", "clr", "clear", "date"].includes(name)) return "";
      if (named.text) return named.text;
      if (pos.length && !/^\d+$/.test(pos[0])) return pos[1] && /^\d[\d,]*$/.test(pos[1]) ? `${pos[1]} ${pos[0]}` : pos[0];
      if (pos.length && /^\d+$/.test(pos[0])) return `${pos[0]} ${parts[0]}`;
      return "";
    });
  }
  t = t.replace(/\{\{|\}\}/g, "");
  t = t.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1");
  t = t.replace(/\[https?:\/\/\S+\s+([^\]]*)\]/g, "$1").replace(/\[https?:\/\/\S+\]/g, "");
  t = t.replace(/<[^>]+>/g, "");
  t = t.replace(/'''?/g, "");
  t = t.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
  t = t.replace(/\s*\n\s*\*\s*/g, ", ").replace(/(^|\s)\*\s+/g, "$1");
  t = t.replace(/\s+/g, " ").replace(/\s+,/g, ",").replace(/(,\s*)+/g, ", ").replace(/^[\s,;:]+|[\s,;]+$/g, "").trim();
  return t;
}

type State = "active" | "expired" | null;
const EXPIRED_RE = /\b(expired|inactive|outdated|discontinued|no longer)\b/i;
const ACTIVE_RE = /\b(active|working|current|limited[- ]time|available)\b/i;

function headingState(text: string): State {
  const t = text.replace(/'''?/g, "").trim();
  if (EXPIRED_RE.test(t)) return "expired";
  if (ACTIVE_RE.test(t)) return "active";
  return null;
}

interface Table { state: State; caption: string; lines: string[] }
interface Cell { raw: string }

const CODE_RE = /^[A-Za-z0-9][A-Za-z0-9_!?@#$%^&*+\-. ]{1,48}$/;

export function parseWikiCodes(wikitext: string, now = Date.now()): WikiCodesResult {
  const lines = String(wikitext ?? "").replace(/\r/g, "").split("\n");
  let section: State = null;
  let table: Table | null = null;
  const tables: Table[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (table) {
      if (/^\|\}/.test(line)) { tables.push(table); table = null; continue; }
      if (/^\|\+/.test(line)) { table.caption = line.slice(2); continue; }
      table.lines.push(raw);
      continue;
    }
    if (/^\{\|/.test(line)) { table = { state: section, caption: "", lines: [] }; continue; }
    const h = /^(={2,6})\s*(.*?)\s*\1\s*$/.exec(line) || /^\|?-\|?\s*([^=|]{2,60}?)\s*=\s*$/.exec(line);
    if (h) {
      const isHeading = line.startsWith("=");
      const text = (isHeading ? h[2] : h[1]) ?? "";
      const st = headingState(text);
      if (st) section = st;
      else if (isHeading && h[1] === "==") section = null;
    }
  }
  if (table) tables.push(table);

  const active: CodeEntry[] = [];
  const expired: CodeEntry[] = [];
  let foundActiveTable = false;

  for (const tb of tables) {
    const capState = tb.caption ? headingState(tb.caption) : null;
    const state = capState ?? tb.state;
    if (state !== "active" && state !== "expired") continue;
    if (state === "active") foundActiveTable = true;

    const rows: Cell[][] = [];
    let cur: Cell[] | null = null;
    let headers: string[] = [];
    let open = 0; // unclosed {{ / [[ on the previous physical line
    for (const raw of tb.lines.join("\n").split("\n")) {
      const line = raw.trim();
      const continues = open > 0;
      open = Math.max(0, open + braceBalance(raw));
      if (!continues && /^\|-/.test(line) && !/^\|-\|/.test(line)) { if (cur) rows.push(cur); cur = []; continue; }
      if (!continues && /^!/.test(line) && cur === null) {
        headers.push(...splitTop(line.slice(1), "!!").map((x) => cleanWiki(stripAttrs(x)).toLowerCase()));
        continue;
      }
      if (!continues && /^[|!]/.test(line)) {
        if (cur === null) cur = [];
        const marker = line[0];
        const cells = splitTop(line.slice(1), marker === "!" ? "!!" : "||").flatMap((c) => splitTop(c, "!!"));
        cur.push(...cells.map((c) => ({ raw: c })));
        continue;
      }
      if (cur && cur.length && line) cur[cur.length - 1].raw += "\n" + raw;
    }
    if (cur) rows.push(cur);

    const codeIdx = Math.max(0, headers.findIndex((h) => /code/.test(h)));
    const rewardIdx = headers.findIndex((h) => /reward|item/.test(h));
    const detailIdx = headers.findIndex((h) => /detail|source|note/.test(h));
    const expIdx = headers.findIndex((h) => /expire|expiration/.test(h));

    for (const row of rows) {
      if (!row.length) continue;
      const codeRaw = row[Math.min(codeIdx, row.length - 1)].raw;
      if (/\[https?:\/\//.test(codeRaw) && !/\{\{\s*(code|copytext)\s*\|/i.test(codeRaw)) continue;
      const tpl = /\{\{\s*(?:code|copytext)\s*\|\s*([^|}]+)/i.exec(codeRaw);
      const tag = /<code>([\s\S]*?)<\/code>/i.exec(codeRaw);
      let code = tpl ? tpl[1] : tag ? tag[1] : cleanWiki(stripAttrs(codeRaw));
      code = code.replace(/'''?/g, "").replace(/<[^>]+>/g, "").trim();
      if (!CODE_RE.test(code) || /\s{2,}/.test(code)) continue;
      if (/^(codes?|n\/a|none|tbd|unknown)$/i.test(code)) continue;

      let reward = rewardIdx >= 0 && row[rewardIdx] ? cleanWiki(stripAttrs(row[rewardIdx].raw)) : "";
      if (reward.length < 2 && detailIdx >= 0 && row[detailIdx]) reward = cleanWiki(stripAttrs(row[detailIdx].raw));
      if (reward.length < 2) {
        const others = row
          .filter((_, i) => i !== codeIdx)
          .map((c) => cleanWiki(stripAttrs(c.raw)))
          .filter((x) => x && !/^(all|n\/a|\d+\+?)$/i.test(x) && !/^(january|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(x));
        reward = others[0] || "";
      }
      reward = (reward || "In-game rewards").slice(0, 220);

      let isExpired = state === "expired";
      if (!isExpired && expIdx >= 0 && row[expIdx]) {
        const dm = /\{\{\s*date\s*\|\s*(\d{4})\s*\|\s*(\d{1,2})\s*\|\s*(\d{1,2})\s*\}\}\s*(?:,?\s*(\d{1,2}):(\d{2})\s*UTC)?/i.exec(row[expIdx].raw);
        if (dm) {
          const t = Date.UTC(+dm[1], +dm[2] - 1, +dm[3], dm[4] ? +dm[4] : 23, dm[5] ? +dm[5] : 59);
          if (t < now) isExpired = true;
        }
      }
      (isExpired ? expired : active).push({ code, reward, status: "community" });
    }
  }

  const seen = new Set<string>();
  const act = active.filter((x) => { const k = x.code.toUpperCase(); if (seen.has(k)) return false; seen.add(k); return true; });
  const exp = expired.filter((x) => { const k = x.code.toUpperCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 12);
  return { active: act, expired: exp, foundActiveTable };
}
