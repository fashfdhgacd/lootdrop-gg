// Indonesian, ad-free owner panel at /pemilik for LootDrop.
// Auth: owner password (Worker secret PEMILIK_PASSWORD) -> HMAC-signed HttpOnly cookie, 30 days.
import { buildStats, type StatsEnv } from "./stats";
import { refreshAllContent } from "./content-store";

const COOKIE = "ld_pemilik";
const SESSION_SECONDS = 30 * 86400;

export const PEMILIK_HEADERS: Record<string, string> = {
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Cache-Control": "no-store, private",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
};

function b64url(bytes: ArrayBuffer): string {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("lootdrop-pemilik|" + secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg)));
}

async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

export async function safeEqual(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha256(a), sha256(b)]);
  let diff = x.length ^ y.length;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ (y[i] ?? 0);
  return diff === 0;
}

function ownerSecret(env: StatsEnv): string {
  return (env.PEMILIK_PASSWORD || "").trim();
}

function readCookie(request: Request, name: string): string {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return "";
}

export async function isOwner(request: Request, env: StatsEnv): Promise<boolean> {
  const secret = ownerSecret(env);
  if (!secret) return false;
  const token = readCookie(request, COOKIE);
  const dot = token.indexOf(".");
  if (dot < 1) return false;
  const exp = Number(token.slice(0, dot));
  if (!Number.isFinite(exp) || exp < Date.now() / 1000) return false;
  return safeEqual(token.slice(dot + 1), await hmac(secret, "v1|" + exp));
}

async function makeCookie(secret: string, secure: boolean): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const sig = await hmac(secret, "v1|" + exp);
  return `${COOKIE}=${exp}.${sig}; Path=/; Max-Age=${SESSION_SECONDS}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
}

function page(body: string, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8", ...PEMILIK_HEADERS, ...extra } });
}

function json(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...PEMILIK_HEADERS, ...extra } });
}

const CSS = `
*{box-sizing:border-box}body{margin:0;background:#0b0f17;color:#e6e9ef;font:14px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
a{color:#7dd3fc}.wrap{max-width:1100px;margin:0 auto;padding:16px}
header.top{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-bottom:14px}
h1{font-size:20px;margin:0}h2{font-size:15px;margin:0 0 10px;color:#cbd5e1}
.muted{color:#8b95a7;font-size:12px}
.btn{background:#1f6feb;color:#fff;border:0;border-radius:8px;padding:8px 14px;font-weight:600;cursor:pointer;font-size:13px}
.btn.ghost{background:#1b2333;color:#cbd5e1}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-bottom:14px}
.kpi{background:#111827;border:1px solid #1f2937;border-radius:12px;padding:12px 14px}
.kpi .l{font-size:12px;color:#8b95a7;text-transform:uppercase;letter-spacing:.06em}
.kpi .v{font-size:28px;font-weight:700;margin-top:2px}
.kpi .s{font-size:12px;color:#9ca3af}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px}
.card{background:#111827;border:1px solid #1f2937;border-radius:12px;padding:14px;margin-bottom:12px;overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:6px 6px;border-bottom:1px solid #1f2937;text-align:left}
th{color:#8b95a7;font-weight:600;font-size:12px}td.n,th.n{text-align:right;white-space:nowrap}
.chart{display:flex;align-items:flex-end;gap:6px;height:180px;padding-top:8px}
.bar{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%;min-width:0}
.bar .stack{width:100%;display:flex;gap:2px;align-items:flex-end;justify-content:center;height:150px}
.bar i{display:block;width:45%;border-radius:3px 3px 0 0;min-height:1px}
.bar .v{background:#3b82f6}.bar .u{background:#22c55e}
.bar small{font-size:10px;color:#8b95a7;margin-top:4px;white-space:nowrap}
.legend span{margin-right:12px;font-size:12px;color:#9ca3af}.legend b{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px}
.login{max-width:360px;margin:12vh auto;background:#111827;border:1px solid #1f2937;border-radius:14px;padding:22px}
.login input{width:100%;background:#0b0f17;border:1px solid #2b3648;color:#fff;border-radius:8px;padding:11px;margin:10px 0;font-size:15px}
.err{color:#f87171;font-size:13px;min-height:18px}
.dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#22c55e;margin-right:6px;box-shadow:0 0 0 3px rgba(34,197,94,.2)}
`;

function shell(title: string, body: string): string {
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive"><meta name="referrer" content="no-referrer"><title>${title}</title><style>${CSS}</style></head>
<body>${body}</body></html>`;
}

function loginPage(error = "", status = 200): Response {
  return page(shell("Masuk Panel Pemilik · LootDrop", `<div class="wrap"><form class="login" method="post" action="/pemilik/login" autocomplete="on">
<div class="muted" style="letter-spacing:.12em;text-transform:uppercase;color:#5eead4;font-weight:600">LootDrop · Pemilik</div>
<h1 style="margin:4px 0 6px">Masuk panel</h1>
<div class="muted">Masukkan kata sandi pemilik untuk melihat statistik pengunjung.</div>
<input type="password" name="password" placeholder="Kata sandi pemilik" autocomplete="current-password" required autofocus>
<div class="err">${error}</div>
<button class="btn" type="submit" style="width:100%">Masuk</button>
</form></div>`), status);
}

const DASHBOARD = shell("Panel Pemilik · LootDrop", `<div class="wrap">
<header class="top"><div><h1><span class="dot"></span>Panel Pemilik LootDrop</h1><div class="muted" id="updated">Memuat data…</div></div>
<div style="display:flex;gap:8px;align-items:center"><label class="muted"><input type="checkbox" id="auto" checked> Auto-refresh 60 dtk</label>
<button class="btn" id="refresh" type="button">Perbarui</button>
<form method="post" action="/pemilik/logout" style="margin:0"><button class="btn ghost" type="submit">Keluar</button></form></div></header>
<div class="kpis">
<div class="kpi"><div class="l">Online sekarang</div><div class="v" id="k-online">–</div><div class="s">sesi aktif 5 menit terakhir</div></div>
<div class="kpi"><div class="l">Hari ini (WIB)</div><div class="v" id="k-today">–</div><div class="s">pageviews · <b id="k-today-u">–</b> pengunjung unik</div></div>
<div class="kpi"><div class="l">7 hari terakhir</div><div class="v" id="k-week">–</div><div class="s">pageviews · <b id="k-week-u">–</b> pengunjung unik (per hari)</div></div>
<div class="kpi"><div class="l">Interaksi hari ini</div><div class="s" style="margin-top:6px">Salin kode: <b id="k-copy">–</b><br>Klik klaim game: <b id="k-deal">–</b><br>Main Daily Games: <b id="k-daily">–</b></div></div>
</div>
<div class="card"><h2>Grafik 14 hari terakhir (WIB)</h2><div class="legend"><span><b style="background:#3b82f6"></b>Pageviews</span><span><b style="background:#22c55e"></b>Pengunjung unik</span></div><div class="chart" id="chart"></div></div>
<div class="grid">
<div class="card"><h2>Sumber Trafik</h2><table><thead><tr><th>Sumber</th><th class="n">Hari ini</th><th class="n">7 hari</th></tr></thead><tbody id="sources"></tbody></table></div>
<div class="card"><h2>Halaman Terpopuler (7 hari)</h2><table><thead><tr><th>Halaman</th><th class="n">Views</th><th class="n">Unik</th></tr></thead><tbody id="pages"></tbody></table></div>
<div class="card"><h2>Negara Pengunjung (7 hari)</h2><table><thead><tr><th>Negara</th><th class="n">Views</th><th class="n">Unik</th></tr></thead><tbody id="countries"></tbody></table></div>
<div class="card"><h2>Status Konten Otomatis</h2><table><tbody id="content"></tbody></table></div>
</div>
<div class="muted">Panel ini bebas iklan dan tidak dihitung sebagai kunjungan. Data mentah disimpan 30 hari, lalu diringkas otomatis.</div>
</div>
<script>
(function(){
  var nf = new Intl.NumberFormat("id-ID");
  function n(x){ return nf.format(Math.max(0, Number(x) || 0)); }
  function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  function wib(iso){ try { return new Date(iso).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) + " WIB"; } catch(e) { return iso || "-"; } }
  var regionNames = null; try { regionNames = new Intl.DisplayNames(["id"], { type: "region" }); } catch(e) {}
  function country(c){ if (!c || c === "XX" || c === "T1") return c === "T1" ? "Tor (anonim)" : "Tidak diketahui"; try { return regionNames ? regionNames.of(c) + " (" + c + ")" : c; } catch(e) { return c; } }
  function rows(el, list, cols, empty){ var h = ""; (list || []).forEach(function(r){ h += "<tr>" + cols.map(function(c, i){ return '<td' + (i ? ' class="n"' : '') + '>' + c(r) + "</td>"; }).join("") + "</tr>"; }); el.innerHTML = h || '<tr><td colspan="' + cols.length + '" class="muted">' + empty + "</td></tr>"; }
  function render(d){
    document.getElementById("k-online").textContent = n(d.online);
    document.getElementById("k-today").textContent = n(d.todayStats.views);
    document.getElementById("k-today-u").textContent = n(d.todayStats.uniques);
    document.getElementById("k-week").textContent = n(d.week.views);
    document.getElementById("k-week-u").textContent = n(d.week.uniques);
    document.getElementById("k-copy").textContent = n(d.interactions.code_copy);
    document.getElementById("k-deal").textContent = n(d.interactions.deal_click);
    document.getElementById("k-daily").textContent = n(d.interactions.daily_play);
    var max = 1; d.chart.forEach(function(c){ max = Math.max(max, c.views, c.uniques); });
    document.getElementById("chart").innerHTML = d.chart.map(function(c){
      var hv = Math.round(c.views / max * 140), hu = Math.round(c.uniques / max * 140);
      return '<div class="bar" title="' + esc(c.day) + ': ' + n(c.views) + ' views, ' + n(c.uniques) + ' unik"><div class="stack"><i class="v" style="height:' + hv + 'px"></i><i class="u" style="height:' + hu + 'px"></i></div><small>' + esc(c.day.slice(8, 10)) + "/" + esc(c.day.slice(5, 7)) + "</small></div>";
    }).join("");
    var map = {};
    (d.sources7 || []).forEach(function(r){ map[r.source] = { source: r.source, t: 0, w: r.views }; });
    (d.sourcesToday || []).forEach(function(r){ map[r.source] = map[r.source] || { source: r.source, t: 0, w: 0 }; map[r.source].t = r.views; });
    var src = Object.keys(map).map(function(k){ return map[k]; }).sort(function(a, b){ return b.w - a.w || b.t - a.t; });
    rows(document.getElementById("sources"), src, [function(r){ return esc(r.source); }, function(r){ return n(r.t); }, function(r){ return n(r.w); }], "Belum ada data");
    rows(document.getElementById("pages"), d.topPages, [function(r){ return '<a href="' + esc(r.path) + '" target="_blank" rel="noopener">' + esc(r.path) + "</a>"; }, function(r){ return n(r.views); }, function(r){ return n(r.uniques); }], "Belum ada data");
    rows(document.getElementById("countries"), d.countries, [function(r){ return esc(country(r.country)); }, function(r){ return n(r.views); }, function(r){ return n(r.uniques); }], "Belum ada data");
    var c = d.content || {};
    var dev = (d.devices || []).map(function(r){ return (r.device === "mobile" ? "HP" : "Desktop") + " " + n(r.views); }).join(" · ") || "-";
    document.getElementById("content").innerHTML =
      "<tr><td>Game gratis aktif</td><td class=n>" + n(c.freeGames) + " (Android/Mobile: " + n(c.androidGames) + ")</td></tr>" +
      "<tr><td>Game gratis akan datang</td><td class=n>" + n(c.upcoming) + "</td></tr>" +
      "<tr><td>Diskon besar (CheapShark)</td><td class=n>" + n(c.deals) + " deals (" + n(c.curatedDeals) + " halaman /deal/)</td></tr>" +
      "<tr><td>Loot &amp; Twitch Drops</td><td class=n>" + n(c.lootDrops) + " drops</td></tr>" +
      "<tr><td>Trailer YouTube Gaming</td><td class=n>" + n(c.videos) + " video</td></tr>" +
      "<tr><td>Trending Steam &amp; Arsip Epic</td><td class=n>" + n(c.trendingSteam) + " Steam · " + n(c.epicArchive) + " Epic</td></tr>" +
      "<tr><td>Rekomendasi game gratis</td><td class=n>" + n(c.recommendations) + " game</td></tr>" +
      "<tr><td>Berita gaming (RSS)</td><td class=n>" + n(c.news) + " artikel</td></tr>" +
      "<tr><td>Kode redeem aktif</td><td class=n>" + n(c.activeCodes) + " (" + n(c.codeGames) + " game)</td></tr>" +
      "<tr><td>Refresh cron terakhir</td><td class=n>" + esc(wib(c.lastRefresh)) + (c.fallback ? " (cadangan)" : "") + "</td></tr>" +
      "<tr><td>Ping IndexNow terakhir</td><td class=n>" + (c.lastIndexNowAt ? esc(wib(c.lastIndexNowAt)) + " (" + n(c.lastIndexNowCount) + " URL, HTTP " + (c.lastIndexNowStatus || "-") + ")" : "Belum pernah") + "</td></tr>" +
      "<tr><td>Baris data D1</td><td class=n>" + n(c.d1Rows) + "</td></tr>" +
      "<tr><td>Perangkat (7 hari)</td><td class=n>" + esc(dev) + "</td></tr>" +
      "<tr><td>Database</td><td class=n>" + (d.dbOk ? "D1 tersambung" : "D1 bermasalah") + "</td></tr>";
    document.getElementById("updated").textContent = "Terakhir diperbarui: " + wib(d.generatedAt) + " · Hari ini: " + d.today;
  }
  function load(){
    document.getElementById("updated").textContent = "Memuat data…";
    fetch("/api/pemilik/stats", { credentials: "same-origin", cache: "no-store" }).then(function(r){
      if (r.status === 401) { location.reload(); return null; }
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function(d){ if (d) render(d); }).catch(function(e){ document.getElementById("updated").textContent = "Gagal memuat: " + e.message; });
  }
  document.getElementById("refresh").addEventListener("click", load);
  setInterval(function(){ if (document.getElementById("auto").checked && !document.hidden) load(); }, 60000);
  load();
})();
</script>`);

export async function handlePemilik(request: Request, env: StatsEnv, path: string): Promise<Response | null> {
  const secure = new URL(request.url).protocol === "https:";

  if (path === "/pemilik") {
    if (request.method !== "GET" && request.method !== "HEAD") return page("Method Not Allowed", 405);
    if (!(await isOwner(request, env))) return loginPage(ownerSecret(env) ? "" : "Panel belum dikonfigurasi.");
    return page(DASHBOARD);
  }

  if (path === "/pemilik/login") {
    if (request.method !== "POST") return new Response(null, { status: 303, headers: { Location: "/pemilik", ...PEMILIK_HEADERS } });
    const secret = ownerSecret(env);
    let given = "";
    try {
      const ct = request.headers.get("content-type") || "";
      if (ct.includes("application/json")) given = String((await request.json() as any)?.password || "");
      else given = String((await request.formData()).get("password") || "");
    } catch {}
    if (!secret || !(await safeEqual(given.trim(), secret))) {
      // Small delay to slow down guessing.
      await new Promise((r) => setTimeout(r, 600));
      return loginPage("Kata sandi salah.", 401);
    }
    return new Response(null, { status: 303, headers: { Location: "/pemilik", "Set-Cookie": await makeCookie(secret, secure), ...PEMILIK_HEADERS } });
  }

  if (path === "/pemilik/logout") {
    return new Response(null, { status: 303, headers: { Location: "/pemilik", "Set-Cookie": `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`, ...PEMILIK_HEADERS } });
  }

  if (path === "/pemilik/refresh" && request.method === "POST") {
    if (!(await isOwner(request, env))) return json({ ok: false, error: "unauthorized" }, 401);
    const summary = await refreshAllContent(env);
    return json({ ok: true, summary });
  }

  if (path === "/api/pemilik/stats") {
    if (!(await isOwner(request, env))) return json({ ok: false, error: "unauthorized" }, 401);
    if (request.method !== "GET" && request.method !== "HEAD") return json({ ok: false, error: "method" }, 405);
    return json(await buildStats(env));
  }

  return null;
}
