// Bench rehearsal (package 21): drives the real screens in headless Chrome, tablet landscape with touch.
// Run against the running dev server. Data is the T21 set made by scripts/bench-setup.ts; see docs/bench-test-protocol.md.
//   BENCH_WORK=<dir> PUPPETEER_DIR=<dir with node_modules/puppeteer-core> node scripts/bench-rehearsal.mjs run|merchant|admin|layout
// Writes results.json, events.json, merchant.json, admin.json, layout.json and screenshots into BENCH_WORK.
// The password is read from creds.json and typed into the forms; it is never printed.
import { createRequire } from "node:module";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { mkdirSync } from "node:fs";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { parse as parseCsv } from "csv-parse/sync";

const WORK = process.env.BENCH_WORK;
const PP = process.env.PUPPETEER_DIR;
const BASE = process.env.BENCH_BASE ?? "http://localhost:3000";
if (!WORK || !PP) throw new Error("Set BENCH_WORK and PUPPETEER_DIR");
const puppeteer = createRequire(path.join(PP, "x.js"))("puppeteer-core");
const creds = JSON.parse(readFileSync(path.join(WORK, "creds.json"), "utf8"));
const plan = JSON.parse(readFileSync(path.join(WORK, "plan.json"), "utf8"));
const SHOTS = path.join(WORK, "shots");
mkdirSync(SHOTS, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (a, p) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.ceil((p / 100) * a.length) - 1)] : null);
const readJson = (f, d) => (existsSync(path.join(WORK, f)) ? JSON.parse(readFileSync(path.join(WORK, f), "utf8")) : d);
const writeJson = (f, v) => writeFileSync(path.join(WORK, f), JSON.stringify(v, null, 1));

async function launch(width, height) {
  const browser = await puppeteer.launch({
    executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
    userDataDir: path.join(WORK, `profile-${process.argv[2]}-${Date.now()}`),
    args: ["--no-first-run"],
    defaultViewport: { width, height, hasTouch: true, deviceScaleFactor: 2, isMobile: false },
  });
  const page = (await browser.pages())[0] ?? (await browser.newPage());
  page.setDefaultTimeout(Number(process.env.BENCH_TIMEOUT ?? 120000));
  return { browser, page };
}

// ---- events: console errors, failed requests, server errors, with the garment and step they happened in
const ctx = { idx: 0, step: "" };
function watch(page, events) {
  page.on("console", (m) => { if (m.type() === "error") events.push({ ...ctx, kind: "console", text: m.text().slice(0, 300), url: m.location()?.url ?? "" }); });
  page.on("pageerror", (e) => events.push({ ...ctx, kind: "pageerror", text: String(e.message).slice(0, 300) }));
  page.on("requestfailed", (r) => events.push({ ...ctx, kind: "requestfailed", url: r.url().replace(BASE, ""), text: r.failure()?.errorText ?? "" }));
  page.on("response", (r) => { if (r.status() >= 400) events.push({ ...ctx, kind: "http", status: r.status(), url: r.url().replace(BASE, ""), method: r.request().method() }); });
}

// ---- touch helpers
let taps = 0, typed = 0, obscured = [];
async function hit(page, handle) {
  const box = await handle.boundingBox();
  if (!box) return { ok: false };
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const ok = await page.evaluate((x, y, el) => { const t = document.elementFromPoint(x, y); return !!t && (el.contains(t) || t.contains(el)); }, x, y, handle);
  return { ok, x, y };
}
async function tapHandle(page, handle, what) {
  await handle.evaluate((e) => e.scrollIntoView({ block: "center" }));
  let h = await hit(page, handle);
  if (!h.ok) {
    await handle.evaluate((e) => e.scrollIntoView({ block: "start" }));
    await page.evaluate(() => window.scrollBy(0, -140));
    h = await hit(page, handle);
    obscured.push({ ...ctx, what });
  }
  if (!h.x) throw new Error(`cannot tap ${what}`);
  taps++;
  await page.touchscreen.tap(h.x, h.y);
  return h;
}
const tapSel = async (page, sel, what = sel) => tapHandle(page, await page.waitForSelector(sel, { visible: true }), what);
async function tapText(page, tag, text) {
  const h = await page.waitForFunction((tag, text) => [...document.querySelectorAll(tag)].find((e) => e.textContent.trim() === text && e.offsetParent !== null), {}, tag, text);
  return tapHandle(page, h.asElement(), text);
}
const tapLabelOf = async (page, sel) => {
  const input = await page.waitForSelector(sel);
  const label = await input.evaluateHandle((e) => e.closest("label"));
  return tapHandle(page, label.asElement(), sel);
};
async function typeInto(page, handle, text, delay = 4) {
  typed++;
  await handle.focus();
  await page.keyboard.type(text, { delay });
}

const pathname = (page) => page.evaluate(() => location.pathname);
const waitPath = (page, re, timeout = 120000) => page.waitForFunction((src) => new RegExp(src).test(location.pathname), { timeout }, re.source);

async function login(page, email, password) {
  await page.goto(`${BASE}/login`, { waitUntil: "load" });
  await page.waitForSelector("#email", { timeout: 30000 }).catch(async (e) => { await page.screenshot({ path: path.join(SHOTS, "login-fail.png") }); console.log("login page text:", JSON.stringify((await page.evaluate(() => document.body.innerText)).slice(0, 200)), page.url()); throw e; });
  await typeInto(page, await page.$("#email"), email, 2);
  await typeInto(page, await page.$("#password"), password, 2);
  await tapSel(page, "button[type=submit]", "Sign in");
  await page.waitForFunction(() => !["/login", "/"].includes(location.pathname), { timeout: 60000 });
}
async function signOut(page) {
  const h = await page.waitForFunction(() => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Sign out" && b.offsetParent !== null));
  await tapHandle(page, h.asElement(), "Sign out");
  await waitPath(page, /^\/login/);
}
async function scanReady(page) {
  await waitPath(page, /^\/scan$/);
  await page.waitForSelector("input[name=code]:not([disabled])");
}
async function toScan(page) {
  if ((await pathname(page)) !== "/scan") await page.goto(`${BASE}/scan`, { waitUntil: "load" });
  await scanReady(page);
}

// ---- the garment
let net = null;
async function setNetwork(page, slow) {
  net ??= await page.createCDPSession();
  await net.send("Network.enable");
  await net.send("Network.emulateNetworkConditions", slow
    ? { offline: false, latency: 400, downloadThroughput: (400 * 1024) / 8, uploadThroughput: (400 * 1024) / 8 }
    : { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
}

async function processGarment(page, g, d, st) {
  const t = { photos: [] };
  const mark = () => Date.now();
  const rec = { idx: g.idx, kind: g.kind, expectedGrade: g.expectedGrade, method: g.method, notes: [] };
  taps = 0; typed = 0; obscured = [];
  const t0 = mark();
  const slow = d.slow3g.includes(g.idx);
  if (slow && !st.slow) { await setNetwork(page, true); st.slow = true; }
  if (!slow && st.slow) { await setNetwork(page, false); st.slow = false; }
  rec.slow3g = slow;

  // 1. scan or search
  ctx.step = "scan";
  await toScan(page);
  const input = await page.$("input[name=code]");
  let s0 = mark();
  await input.focus();
  await input.evaluate((e) => e.select());
  await page.keyboard.type(g.code, { delay: g.method === "ean" ? 6 : 25 });
  typed++;
  s0 = mark();
  await page.keyboard.press("Enter");
  const state = async () => {
    const h = await page.waitForFunction(() => {
      if (location.pathname.startsWith("/scan/check/") && document.querySelector("input[type=radio]")) return "check";
      if (location.pathname === "/scan" && document.querySelector("a[href^='/scan/check/']")) return "candidates";
      if (location.pathname === "/scan" && document.body.innerText.includes("No product found")) return "none";
      return false;
    });
    return h.jsonValue();
  };
  let s = await state();
  if (g.method === "title") {
    if (s !== "candidates") throw new Error(`title search gave ${s}`);
    t.candidates = await page.$$eval("a[href^='/scan/check/']", (a) => a.length);
    const link = await page.evaluateHandle((title) => [...document.querySelectorAll("a[href^='/scan/check/']")].find((a) => a.textContent.includes(title + " ") || a.textContent.startsWith(title)), g.title);
    if (!link.asElement()) throw new Error("candidate not in list");
    await tapHandle(page, link.asElement(), "candidate");
    await waitPath(page, /^\/scan\/check\//);
    s = await state();
  }
  t.scan = mark() - s0;
  if (g.method === "notfound") {
    if (s !== "none") throw new Error(`unknown code gave ${s}`);
    await tapText(page, "a", "Record as unidentified");
    await waitPath(page, /^\/scan\/unidentified/);
    const note = await page.waitForSelector("#note");
    await note.evaluate((e) => (e.value = ""));
    await typeInto(page, note, g.note, 2);
    ctx.step = "save";
    const c0 = mark();
    await tapText(page, "button", "Save unidentified item");
    await waitPath(page, /\/photos$/);
    await page.waitForSelector("input[type=file]");
    t.checkSave = mark() - c0;
  } else {
    if (s !== "check") throw new Error(`code ${g.code} gave ${s}`);

    // 2. checklist
    ctx.step = "checklist";
    const f0 = mark();
    const names = Object.keys(g.answers);
    const half = Math.floor(names.length / 2);
    await page.waitForFunction(() => { const el = document.querySelector("input[type=radio]"); const k = el && Object.keys(el).find((x) => x.startsWith("__reactProps")); return !!k && typeof el[k].onChange === "function"; }, { timeout: 400000 });
    const answer = async (name) => tapLabelOf(page, `input[name="a:${name}"][value="${g.answers[name]}"]`);
    if (d.reload.includes(g.idx)) {
      for (const n of names.slice(0, half)) await answer(n);
      await page.reload({ waitUntil: "load" });
      await page.waitForSelector("input[type=radio]");
      await page.waitForFunction(() => { const el = document.querySelector("input[type=radio]"); const k = el && Object.keys(el).find((x) => x.startsWith("__reactProps")); return !!k && typeof el[k].onChange === "function"; }, { timeout: 400000 });
      const kept = await page.$$eval("input[type=radio]:checked", (e) => e.length);
      rec.notes.push(`reload mid-checklist: ${kept} of ${half} answers still selected after reload`);
      t.reloadKept = kept;
      for (const n of names) await answer(n);
    } else {
      for (const n of names) await answer(n);
    }
    for (const f of g.flaws) await tapLabelOf(page, `input[name=flaw][value="${f}"]`);
    if (g.orderNumber) await typeInto(page, await page.waitForSelector("#orderNumber"), g.orderNumber, 2);
    t.fill = mark() - f0;

    ctx.step = "save";
    const c0 = mark();
    const saveBtn = await page.evaluateHandle(() => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Save and continue"));
    const h = await tapHandle(page, saveBtn.asElement(), "Save and continue");
    if (d.dblCheck.includes(g.idx)) { await sleep(40); taps++; await page.touchscreen.tap(h.x, h.y); rec.notes.push("double tap on checklist save"); }
    await waitPath(page, /\/photos$/);
    await page.waitForSelector("input[type=file]");
    t.checkSave = mark() - c0;
  }
  rec.itemId = (await pathname(page)).split("/")[3];

  // 3. photos
  ctx.step = "photos";
  const shotIdx = g.method === "notfound" ? [1, 2] : g.expectedPhotos === 4 ? [0, 1, 2, 3] : [0, 1, 2];
  const upload = async (i, label) => {
    const files = await page.$$("input[type=file]");
    // On a slow link the page may still be loading its scripts; a photo chosen before they run is ignored.
    await page.waitForFunction((i) => { const el = document.querySelectorAll("input[type=file]")[i]; const k = el && Object.keys(el).find((x) => x.startsWith("__reactProps")); return !!k && typeof el[k].onChange === "function"; }, { timeout: 400000 }, i);
    const file = path.join(WORK, "photos", `photo-${Math.floor(Math.random() * 8)}.jpg`);
    const u0 = mark();
    const resp = page.waitForResponse((r) => r.url().includes("/photos/upload"), { timeout: slow ? 400000 : 120000 });
    taps++;
    await files[i].uploadFile(file);
    const r = await resp;
    if (r.status() !== 200) throw new Error(`upload ${label} status ${r.status()}`);
    await page.waitForFunction((i) => {
      const tile = document.querySelectorAll("input[type=file]")[i]?.closest("div.flex-col");
      return tile && !tile.textContent.includes("Uploading") && tile.querySelector("img") && tile.querySelector("img").complete && tile.querySelector("img").naturalWidth > 0;
    }, { timeout: slow ? 400000 : 120000 }, i);
    const ms = mark() - u0;
    t.photos.push({ shot: label, ms });
  };
  const labels = ["tag_label", "front", "back", "flaw"];
  const abandon = d.abandon.includes(g.idx), discard = d.discard.includes(g.idx), signout = d.signout.includes(g.idx);
  let done = 0;
  for (const i of shotIdx) {
    await upload(i, labels[i]);
    done++;
    if (done === 1 && abandon) {
      ctx.step = "abandon";
      await tapText(page, "a", "Back to scan");
      await scanReady(page);
      const r0 = mark();
      const link = await page.waitForSelector(`a[href="/scan/items/${rec.itemId}"]`);
      await tapHandle(page, link, "in-progress item");
      await waitPath(page, /\/photos$/);
      await page.waitForSelector("input[type=file]");
      t.resume = mark() - r0;
      rec.notes.push("abandoned after 1 photo, resumed from the in-progress list");
      ctx.step = "photos";
    }
    if (done === 1 && signout) {
      ctx.step = "signout";
      await signOut(page);
      const r0 = mark();
      await login(page, creds.operator, creds.password);
      await toScan(page);
      const link = await page.waitForSelector(`a[href="/scan/items/${rec.itemId}"]`);
      await tapHandle(page, link, "in-progress item");
      await waitPath(page, /\/photos$/);
      await page.waitForSelector("input[type=file]");
      t.signoutSignin = mark() - r0;
      rec.notes.push("signed out and in after 1 photo, resumed");
      ctx.step = "photos";
    }
    if (done === 2 && discard) {
      ctx.step = "discard";
      page.once("dialog", (dlg) => dlg.accept());
      await tapText(page, "button", "Discard item");
      await scanReady(page);
      rec.outcome = "discarded";
      rec.notes.push("discarded after 2 photos");
      rec.timings = t; rec.taps = taps; rec.typed = typed; rec.obscured = obscured; rec.wallMs = mark() - t0;
      return rec;
    }
    if (done === 2 && d.retake.includes(g.idx)) {
      await upload(i, `${labels[i]}-retake`);
      rec.notes.push("retook one photo");
    }
  }

  // 4. result
  ctx.step = "result";
  const r0 = mark();
  await tapText(page, "a", "Continue");
  await waitPath(page, /\/result$/);
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "Save and scan next"));
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  t.result = mark() - r0;
  rec.shownGrade = (await page.evaluate(() => document.body.innerText.match(/Grade ([ABCDX])\b/)?.[1])) ?? null;

  // 5. final save
  ctx.step = "finalSave";
  const v0 = mark();
  const fin = await page.evaluateHandle(() => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Save and scan next"));
  const fh = await tapHandle(page, fin.asElement(), "Save and scan next");
  if (d.dblFinal.includes(g.idx)) { await sleep(40); taps++; await page.touchscreen.tap(fh.x, fh.y); rec.notes.push("double tap on final save"); }
  await scanReady(page);
  t.finalSave = mark() - v0;
  rec.outcome = "saved";
  rec.timings = t; rec.taps = taps; rec.typed = typed; rec.obscured = obscured; rec.wallMs = mark() - t0;
  return rec;
}

async function phaseRun() {
  const { browser, page } = await launch(1180, 820);
  const events = readJson("events.json", []);
  watch(page, events);
  const results = readJson("results.json", {});
  const st = { slow: false };
  page.on("dialog", () => {});
  await login(page, creds.operator, creds.password);
  await toScan(page);
  // Shuffled order is already in the plan (garment numbers are random with respect to category).
  let failures = 0, handled = 0;
  for (const g of plan.garments) {
    if (results[g.idx] && results[g.idx].outcome !== "error") continue;
    if (process.env.BENCH_LIMIT && handled++ >= Number(process.env.BENCH_LIMIT)) break;
    ctx.idx = g.idx;
    const before = Date.now();
    try {
      const rec = await processGarment(page, g, plan.dist, st);
      results[g.idx] = rec;
      failures = 0;
      console.log(`#${g.idx} ${g.kind} ${rec.outcome} ${rec.shownGrade ?? "-"}/${g.expectedGrade} ${((Date.now() - before) / 1000).toFixed(1)}s taps=${rec.taps}`);
    } catch (e) {
      failures++;
      console.log(`#${g.idx} ERROR at ${ctx.step}: ${String(e.message).slice(0, 160)}`);
      await page.screenshot({ path: path.join(SHOTS, `error-${g.idx}.png`) }).catch(() => {});
      results[g.idx] = { idx: g.idx, outcome: "error", step: ctx.step, error: String(e.message).slice(0, 300), itemId: (await pathname(page).catch(() => "")).split("/")[3] };
      if (failures >= 3) { writeJson("results.json", results); writeJson("events.json", events); break; }
      await page.goto(`${BASE}/scan`, { waitUntil: "load" }).catch(() => {});
    }
    writeJson("results.json", results);
    writeJson("events.json", events);
  }
  await setNetwork(page, false).catch(() => {});
  await browser.close();
  summarise();
}

function summarise() {
  const results = readJson("results.json", {});
  const rows = Object.values(results).filter((r) => r.timings);
  const steps = {
    "scan to product": (r) => r.timings.scan,
    "save checklist to photos": (r) => r.timings.checkSave,
    "photo upload": null,
    "photos to result": (r) => r.timings.result,
    "final save to scan": (r) => r.timings.finalSave,
  };
  const out = {};
  for (const split of ["normal", "slow3g"]) {
    const sel = rows.filter((r) => (split === "slow3g") === !!r.slow3g && r.outcome === "saved");
    out[split] = { n: sel.length };
    for (const [name, f] of Object.entries(steps)) {
      const v = (f ? sel.map(f) : sel.flatMap((r) => r.timings.photos.filter((p) => !p.shot.endsWith("retake")).map((p) => p.ms))).filter((x) => x != null);
      out[split][name] = { median: pct(v, 50), p90: pct(v, 90), worst: pct(v, 100), count: v.length };
    }
    const wall = sel.filter((r) => !r.notes.length).map((r) => r.wallMs);
    out[split].garmentWall = { median: pct(wall, 50), p90: pct(wall, 90), worst: pct(wall, 100), count: wall.length };
    const tp = sel.map((r) => r.taps);
    out[split].taps = { median: pct(tp, 50), p90: pct(tp, 90), worst: pct(tp, 100) };
  }
  out.counts = { recorded: Object.keys(results).length, saved: rows.filter((r) => r.outcome === "saved").length, discarded: rows.filter((r) => r.outcome === "discarded").length, errors: Object.values(results).filter((r) => r.outcome === "error").length };
  out.gradeShownMismatch = rows.filter((r) => r.outcome === "saved" && r.shownGrade !== r.expectedGrade).map((r) => r.idx);
  out.obscuredTaps = rows.flatMap((r) => r.obscured ?? []);
  out.resume = rows.filter((r) => r.timings.resume).map((r) => r.timings.resume);
  out.signoutSignin = rows.filter((r) => r.timings.signoutSignin).map((r) => r.timings.signoutSignin);
  out.reloadKept = rows.filter((r) => r.timings.reloadKept !== undefined).map((r) => r.timings.reloadKept);
  out.retakes = rows.flatMap((r) => r.timings.photos.filter((p) => p.shot.endsWith("retake")).map((p) => p.ms));
  const events = readJson("events.json", []);
  const group = {};
  for (const e of events) { const k = `${e.kind} ${e.status ?? ""} ${(e.url ?? "").split("?")[0].replace(/[a-z0-9]{25}/g, ":id")} ${e.text ?? ""}`.trim(); group[k] = (group[k] ?? 0) + 1; }
  out.events = group;
  writeJson("summary.json", out);
  console.log("summary written");
}

// ---- merchant viewer
async function phaseMerchant() {
  const { browser, page } = await launch(1180, 820);
  const events = [];
  watch(page, events);
  const results = readJson("results.json", {});
  const saved = plan.garments.filter((g) => results[g.idx]?.outcome === "saved");
  await login(page, creds.viewer, creds.password);
  await page.waitForSelector("#q");
  const out = { finds: [], page2: null, csv: null };
  const today = new Date().toLocaleDateString("sv-SE");
  // ten named items: a spread of grades, found by SKU or order number, some with grade chip and date filter
  const byGrade = {};
  for (const g of saved) (byGrade[g.expectedGrade] ??= []).push(g);
  const chosen = [...byGrade.A.slice(0, 2), ...byGrade.B.slice(0, 2), ...byGrade.C.slice(0, 2), ...byGrade.D.slice(0, 1), ...byGrade.X.filter((g) => g.kind !== "U").slice(0, 2), byGrade.X.find((g) => g.kind === "U") ?? byGrade.A[5]];
  let n = 0;
  for (const g of chosen) {
    n++;
    ctx.idx = g.idx; ctx.step = "find";
    taps = 0; typed = 0;
    const useOrder = n % 2 === 0 || !g.sku;
    const filters = n % 3 === 0 || !(g.sku || g.orderNumber);
    const term = g.sku && !useOrder ? g.sku : g.orderNumber ?? g.sku;
    const t0 = Date.now();
    await page.goto(`${BASE}/items`, { waitUntil: "load" });
    await page.waitForSelector("#q");
    if (filters) {
      await tapLabelOf(page, `input[name=grade][value="${g.expectedGrade}"]`);
      await page.evaluate((d) => { for (const id of ["from", "to"]) { const e = document.getElementById(id); e.value = d; } }, today);
      taps += 2;
    }
    if (term) await typeInto(page, await page.$("#q"), term, 2);

    await tapText(page, "button", "Apply");
    await page.waitForFunction(() => location.search.includes("from=") && document.readyState === "complete" && document.querySelector("table a[href^='/items/']")).catch(async (e) => { await page.screenshot({ path: path.join(SHOTS, "merchant-fail.png") }); console.log("at", page.url(), term); throw e; });
    const rows = await page.$$eval("table tbody tr", (a) => a.length);
    const link = await page.$(`a[href^="/items/${results[g.idx].itemId}"]`);
    if (!link) { out.finds.push({ idx: g.idx, term, ok: false }); continue; }
    await tapHandle(page, link, "item row");
    await page.waitForFunction((g) => location.pathname.includes("/items/") && document.body.innerText.includes(`Grade ${g}`) || document.body.innerText.includes(g), {}, g.expectedGrade);
    const ms = Date.now() - t0;
    const text = await page.evaluate(() => document.body.innerText);
    out.finds.push({ idx: g.idx, grade: g.expectedGrade, by: useOrder ? "order number" : "SKU", filters: filters ? "grade+date" : "none", ms, taps, typed, ok: true, sees: { sku: g.sku ? text.includes(g.sku) : null, order: g.orderNumber ? text.includes(g.orderNumber) : null, grade: text.includes(g.expectedGrade) }, rowsInList: rows });
  }
  // page 2
  ctx.step = "page2";
  await page.goto(`${BASE}/items`, { waitUntil: "load" });
  const p1rows = await page.$$eval("table tbody tr", (r) => r.length);
  const total = await page.evaluate(() => document.body.innerText.match(/(\d+) items/)?.[1]);
  const next = await page.evaluateHandle(() => [...document.querySelectorAll("a")].find((a) => /next/i.test(a.textContent) && a.offsetParent));
  const p2t0 = Date.now();
  await tapHandle(page, next.asElement(), "Next page");
  await page.waitForFunction(() => location.search.includes("page=2"));
  await page.waitForSelector("table tbody tr");
  const p2rows = await page.$$eval("table tbody tr", (r) => r.length);
  const p2ms = Date.now() - p2t0;
  const range = await page.evaluate(() => document.body.innerText.match(/\d+\s*(?:to|-|–)\s*\d+\s*of\s*\d+/i)?.[0] ?? null);
  await page.screenshot({ path: path.join(SHOTS, "items-page2.png") });
  const prev = await page.evaluateHandle(() => [...document.querySelectorAll("a")].find((a) => /previous|prev/i.test(a.textContent) && a.offsetParent));
  await tapHandle(page, prev.asElement(), "Previous page");
  await page.waitForFunction(() => !location.search.includes("page=2"));
  const backRows = await page.$$eval("table tbody tr", (r) => r.length);
  // images on page 2 load?
  out.page2 = { total, page1Rows: p1rows, page2Rows: p2rows, page2Ms: p2ms, range, backRows };
  // CSV export
  ctx.step = "export";
  const e0 = Date.now();
  const csvText = await page.evaluate(async () => { const r = await fetch("/items/export"); return { status: r.status, type: r.headers.get("content-type"), text: await r.text() }; });
  const rowsCsv = parseCsv(csvText.text, { columns: true, skip_empty_lines: true });
  out.csv = { status: csvText.status, type: csvText.type, rows: rowsCsv.length, columns: Object.keys(rowsCsv[0] ?? {}), ms: Date.now() - e0, listTotal: Number(total) };
  out.events = events.length;
  out.eventSample = events.slice(0, 8);
  writeJson("merchant.json", out);
  await browser.close();
  console.log("merchant done", JSON.stringify({ finds: out.finds.length, ok: out.finds.filter((f) => f.ok).length, csv: out.csv.rows, total }));
}

// ---- merchant admin: catalog upload and user creation through the admin forms
async function phaseAdmin() {
  const { browser, page } = await launch(1180, 820);
  const events = [];
  watch(page, events);
  const out = {};
  await login(page, creds.admin, creds.password);
  ctx.step = "upload";
  const url = `${BASE}/admin/merchants/${creds.merchantId}`;
  await page.goto(url, { waitUntil: "load" });
  const upload = async (file) => {
    const input = await page.waitForSelector("#catalog-file");
    await input.uploadFile(path.join(WORK, file));
    const t0 = Date.now();
    await tapText(page, "button", "Upload catalog");
    await page.waitForFunction(() => document.querySelector("[role=alert], [role=status]")?.textContent.match(/Added|row|error|Row/i) || [...document.querySelectorAll("div,p")].some((e) => /^Added \d+/.test(e.textContent.trim())));
    await sleep(300);
    return { ms: Date.now() - t0, text: await page.evaluate(() => document.body.innerText.split("\n").filter((l) => /Added|Duplicate|required|valid|must be|Row|errors?/i.test(l)).slice(0, 12).join(" | ")) };
  };
  out.validUpload = await upload("catalog-valid.csv");
  await page.screenshot({ path: path.join(SHOTS, "admin-upload-valid.png") });
  await page.goto(url, { waitUntil: "load" });
  out.errorUpload = await upload("catalog-errors.csv");
  out.errorUpload.rowsInTable = await page.$$eval("table tbody tr", (r) => r.length);
  await page.screenshot({ path: path.join(SHOTS, "admin-upload-errors.png"), fullPage: true });
  ctx.step = "createUser";
  await page.goto(`${BASE}/admin/users`, { waitUntil: "load" });
  const newPassword = randomBytes(12).toString("hex");
  const email = "t21-created@example.com";
  await typeInto(page, await page.waitForSelector("#user-email"), email, 2);
  await typeInto(page, await page.$("#user-name"), "T21 Created Operator", 2);
  await page.select("#user-role", "OPERATOR");
  const hasCompany = await page.$("#user-company");
  if (hasCompany) await page.select("#user-company", creds.companyId);
  await typeInto(page, await page.$("#user-password"), newPassword, 2);
  const c0 = Date.now();
  await tapText(page, "button", "Create user");
  await page.waitForFunction((email) => document.body.innerText.includes(email) || /created|added/i.test(document.body.innerText), {}, email);
  await sleep(500);
  out.createUser = { ms: Date.now() - c0, feedback: await page.evaluate(() => [...document.querySelectorAll("[role=status],[role=alert]")].map((e) => e.textContent.trim()).join(" | ")), listed: await page.evaluate((e) => document.body.innerText.includes(e), email) };
  await page.screenshot({ path: path.join(SHOTS, "admin-create-user.png") });
  await signOut(page);
  await login(page, email, newPassword);
  await toScan(page);
  out.createUser.canSignInAndReachScan = true;
  out.events = events.slice(0, 8);
  writeJson("admin.json", out);
  await browser.close();
  console.log("admin done", JSON.stringify({ valid: out.validUpload.text.slice(0, 80), err: out.errorUpload.rowsInTable, user: out.createUser.listed }));
}

// ---- check screen: every option reachable above the fixed save bar
async function phaseLayout() {
  const out = {};
  for (const [name, w, h] of [["portrait", 820, 1180], ["landscape", 1180, 820]]) {
    const { browser, page } = await launch(w, h);
    await login(page, creds.operator, creds.password);
    await toScan(page);
    const longest = { sku: "T21-SKU-012" };
    await page.keyboard.type("T21-SKU-012", { delay: 5 });
    await page.keyboard.press("Enter");
    await page.waitForSelector("input[type=radio]");
    // choose the condition that opens the flaw list so the page is as long as it gets
    await tapLabelOf(page, `input[name="a:${CONDITION}"][value="needs_cleaning_or_repair"]`);
    const report = await page.evaluate(() => {
      const bar = [...document.querySelectorAll(".sticky")].find((e) => e.textContent.includes("Save and continue"));
      return { barTop: bar ? Math.round(bar.getBoundingClientRect().top) : null, vh: innerHeight, pageHeight: document.documentElement.scrollHeight, controls: document.querySelectorAll("input[type=radio],input[type=checkbox]").length };
    });
    const names = await page.$$eval("input[type=radio],input[type=checkbox]", (els) => els.map((e) => `${e.name}=${e.value}`));
    const bad = { center: [], focus: [], bottom: [] };
    for (let i = 0; i < names.length; i++) {
      const [n, v] = [names[i].split("=")[0], names[i].split("=").slice(1).join("=")];
      const el = await page.$(`input[name="${n}"][value="${v}"]`);
      const label = (await el.evaluateHandle((e) => e.closest("label"))).asElement();
      await label.evaluate((e) => e.scrollIntoView({ block: "center" }));
      if (!(await hit(page, label)).ok) bad.center.push(names[i]);
      // keyboard path: focus moves the page by the browser's own scrolling
      await page.evaluate(() => window.scrollTo(0, 0));
      await el.focus();
      if (!(await hit(page, label)).ok) bad.focus.push(names[i]);
    }
    // bottom of the page: everything after the last option must be visible and tappable
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await sleep(200);
    const tail = await page.evaluate(() => {
      const ok = (el) => { const r = el.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight && !!t && (el.contains(t) || t.contains(el)); };
      const last = [...document.querySelectorAll("input[type=radio]")].pop().closest("label");
      const find = (t) => [...document.querySelectorAll("a,button")].find((e) => e.textContent.trim() === t);
      return { lastOption: ok(last), order: ok(document.getElementById("orderNumber")), note: ok(document.getElementById("note")), save: ok(find("Save and continue")), cancel: ok(find("Cancel")) };
    });
    await page.screenshot({ path: path.join(SHOTS, `check-${name}-bottom.png`) });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(SHOTS, `check-${name}-top.png`) });
    out[name] = { viewport: `${w}x${h}`, ...report, controlsTested: names.length, unreachableWhenCentred: bad.center, unreachableAfterFocus: bad.focus, bottomOfPage: tail, longestChecklistProduct: longest?.sku };
    await browser.close();
  }
  writeJson("layout.json", out);
  console.log("layout", JSON.stringify(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { tested: v.controlsTested, center: v.unreachableWhenCentred.length, focus: v.unreachableAfterFocus.length, tail: v.bottomOfPage }]))));
}
const CONDITION = "condition";

const phase = process.argv[2];
const run = { run: phaseRun, merchant: phaseMerchant, admin: phaseAdmin, layout: phaseLayout, summary: async () => summarise() }[phase];
if (!run) throw new Error("usage: bench-rehearsal.mjs run|merchant|admin|layout|summary");
run().catch((e) => { console.error(e); process.exitCode = 1; });
