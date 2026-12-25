// Browser tests for the interactive parts (copy buttons, filters, 3 mini-games).
// Needs Playwright + Chrome. PLAYWRIGHT_MODULE can point at a playwright install.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

const BASE = process.env.BASE_URL || "http://127.0.0.1:8797";
let chromium;
try {
  ({ chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright"));
} catch {
  ({ chromium } = await import("/workspace/cos126-audit-fixes/node_modules/playwright/index.mjs"));
}

let browser;
const errors = [];
before(async () => { browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] }); });
after(async () => { await browser?.close(); });

async function page(path, viewport = { width: 390, height: 844 }) {
  const ctx = await browser.newContext({ viewport, permissions: ["clipboard-read", "clipboard-write"] });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(path + ": " + e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(path + " console: " + m.text()); });
  await p.goto(BASE + path, { waitUntil: "networkidle" });
  return p;
}

test("copy button copies code and shows Copied!", async () => {
  const p = await page("/codes/genshin-impact");
  const btn = p.locator("button.copy").first();
  const code = await btn.getAttribute("data-copy");
  await btn.click();
  await p.waitForTimeout(200);
  assert.equal(await btn.textContent(), "Copied!");
  const clip = await p.evaluate(() => navigator.clipboard.readText());
  assert.equal(clip, code);
});

test("platform filter hides other stores", async () => {
  const p = await page("/", { width: 1280, height: 900 });
  const total = await p.locator("[data-stores]").count();
  await p.locator('[data-filter="steam"]').click();
  const visible = await p.locator("[data-stores]:not(.hidden)").count();
  assert.ok(visible >= 1 && visible <= total);
  const stores = await p.locator("[data-stores]:not(.hidden)").evaluateAll((els) => els.map((e) => e.getAttribute("data-stores")));
  assert.ok(stores.every((s) => s.includes("steam")));
});

test("emoji guesser: wrong guess unlocks hint, correct guess finishes, share works", async () => {
  const p = await page("/daily/emoji");
  const data = JSON.parse(await p.locator("#emoji-data").textContent());
  assert.ok(data.length >= 60);
  await p.fill("#emoji-input", "definitely not a game zzz");
  await p.click("#emoji-form button[type=submit]");
  assert.equal(await p.locator("#emoji-hints .hint.open").count(), 1);
  // Switch to practice and solve by brute force over the bank.
  await p.click('[data-mode="practice"]');
  const emoji = (await p.locator("#emoji-stage").textContent()).trim();
  const answer = data.find((d) => d.emoji === emoji).answer;
  await p.fill("#emoji-input", answer.toLowerCase());
  await p.click("#emoji-form button[type=submit]");
  await p.waitForSelector("#emoji-result:not(.hidden)");
  assert.match(await p.locator("#emoji-result").textContent(), /Solved|First try/);
  await p.click("#emoji-result [data-share]");
  await p.waitForTimeout(200);
  const clip = await p.evaluate(() => navigator.clipboard.readText());
  assert.match(clip, /LootDrop Emoji/);
  assert.match(clip, /🟩/);
});

test("emoji daily result persists streak in localStorage", async () => {
  const p = await page("/daily/emoji");
  const data = JSON.parse(await p.locator("#emoji-data").textContent());
  const emoji = (await p.locator("#emoji-stage").textContent()).trim();
  const answer = data.find((d) => d.emoji === emoji).answer;
  await p.fill("#emoji-input", answer);
  await p.click("#emoji-form button[type=submit]");
  await p.waitForSelector("#emoji-result:not(.hidden)");
  const streak = await p.evaluate(() => JSON.parse(localStorage.getItem("ld:streak:emoji")));
  assert.equal(streak.count, 1);
  await p.reload({ waitUntil: "networkidle" });
  assert.equal(await p.locator("#emoji-result:not(.hidden)").count(), 1, "daily result restored");
});

test("reaction test runs 5 rounds and shows rank", async () => {
  const p = await page("/daily/reaction");
  const pad = p.locator("#react-pad");
  await pad.click();
  for (let i = 0; i < 5; i++) {
    await p.waitForSelector("#react-pad.go", { timeout: 8000 });
    await p.waitForTimeout(120);
    await pad.click();
    if (i < 4) { await p.waitForSelector("#react-pad.idle"); await pad.click(); }
  }
  await p.waitForSelector("#react-result:not(.hidden)");
  const txt = await p.locator("#react-result").textContent();
  assert.match(txt, /ms average/);
  assert.match(txt, /Radiant|Immortal|Diamond|Gold|Silver/);
  const pb = await p.evaluate(() => localStorage.getItem("ld:react:pb"));
  assert.ok(pb);
});

test("daily trivia answers 5 questions and shares result", async () => {
  const p = await page("/daily/trivia");
  for (let i = 0; i < 5; i++) {
    await p.locator("#trivia-options .opt").first().click();
    await p.waitForSelector("#trivia-explain:not(.hidden)");
    await p.click("#trivia-next");
  }
  await p.waitForSelector("#trivia-result:not(.hidden)");
  assert.match(await p.locator("#trivia-result").textContent(), /\d \/ 5/);
  await p.click("#trivia-result [data-share]");
  await p.waitForTimeout(200);
  const clip = await p.evaluate(() => navigator.clipboard.readText());
  assert.match(clip, /LootDrop Trivia #/);
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem("ld:trivia:daily")));
  assert.equal(saved.answers.length, 5);
});

test("no JS errors on any page (including Phase 2 hubs)", async () => {
  for (const path of ["/", "/codes", "/daily", "/drops", "/videos", "/trending-free", "/steam-sale-countdown", "/free-games/epic-next", "/free-games/epic-archive", "/games/browser"]) {
    const p = await page(path);
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    assert.equal(overflow, false, `horizontal overflow on ${path}`);
  }
  assert.deepEqual(errors, []);
});
