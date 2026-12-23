// Throwaway data for the bench rehearsal (package 21): everything is named with the prefix T21 and removed by
// `pnpm test:clean T21`. Credentials and the plan go to a work directory, never to the output.
//   pnpm exec tsx scripts/bench-setup.ts setup  <workDir>   company, merchant, users, 120-product catalog, plan, photos
//   pnpm exec tsx scripts/bench-setup.ts verify <workDir>   compares the database and storage with results.json
//   pnpm exec tsx scripts/bench-setup.ts clean  <workDir>   removes the T21 rows, photo files and credentials
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { chmod, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { prisma } from "@/lib/db";
import { importCatalog } from "@/lib/catalog/import";
import { buildChecklist, CONDITION_CHECK, FLAWS_CHECK, type CheckDef } from "@/lib/checklist";
import { gradeItem } from "@/lib/grading";
import { requiredShots } from "@/lib/photos/shots";
import { getPhotoStorage } from "@/lib/photos/storage";
import { createCompany } from "@/lib/companies";
import { createMerchantAs } from "@/lib/merchants";
import { createUser } from "@/lib/users";
import { cleanupTestRows, matchScratchPrefix } from "@/lib/test-helpers";

const PREFIX = "T21";
const TYPES = ["Shirt", "Jacket", "Dress", "Trousers", "Skirt", "Coat", "Jumper", "Shorts", "Blouse", "Hoodie"];
const COLOURS = ["Black", "Blue", "Green", "Red", "White", "Grey"];
const SIZES = ["S", "M", "L", "XL", "36", "40"];

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
const rand = rng(2121);
function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function ean13(n: number): string {
  const body = `210000000${String(n).padStart(3, "0")}`;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(body[i]) * (i % 2 === 0 ? 1 : 3);
  return body + ((10 - (sum % 10)) % 10);
}

type Prod = { n: number; sku: string; ean: string; title: string; size: string; colour: string; parts: string[] };

function products(): Prod[] {
  return Array.from({ length: 120 }, (_, i) => {
    const n = i + 1;
    return {
      n,
      sku: `T21-SKU-${String(n).padStart(3, "0")}`,
      ean: ean13(n),
      title: `T21 ${TYPES[n % 10]} ${String(n).padStart(3, "0")}`,
      size: n % 9 === 0 ? "" : SIZES[n % SIZES.length],
      colour: n % 7 === 0 ? "" : COLOURS[n % COLOURS.length],
      parts: n % 12 === 0 ? ["Belt", "Hood"] : n % 4 === 0 ? ["Belt"] : [],
    };
  });
}

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
function toCsv(rows: Prod[]): string {
  const head = "sku,ean,title,size,colour,brand,material,photo_links,expected_parts";
  return [head, ...rows.map((p) => [p.sku, p.ean, p.title, p.size, p.colour, "T21 Brand", "Cotton", "", p.parts.join("|")].map(csvCell).join(","))].join("\n") + "\n";
}

type Kind = "A" | "B-tags" | "B-minor" | "B-worn" | "B-nolabel" | "C-part" | "C-repair" | "C-brand" | "C-care" | "D" | "X-style" | "X-colour" | "X-size" | "U";
const MIX: [Kind, number][] = [
  ["A", 55], ["B-tags", 8], ["B-minor", 8], ["B-worn", 2], ["B-nolabel", 2],
  ["C-part", 4], ["C-repair", 4], ["C-brand", 1], ["C-care", 1], ["D", 4],
  ["X-style", 4], ["X-colour", 1], ["X-size", 1], ["U", 5],
];

function answersFor(kind: Kind, checks: CheckDef[]): { answers: Record<string, string>; flaws: string[] } {
  const answers: Record<string, string> = {};
  for (const c of checks) {
    answers[c.name] =
      c.name === "style_match" || c.name === "colour_match" || c.name === "size_match" ? "yes"
      : c.name === "brand_label" || c.name === "care_label" || c.name.startsWith("part:") ? "present"
      : c.name === "tags" ? "attached"
      : c.name === "worn" ? "no"
      : "no_flaws";
  }
  let flaws: string[] = [];
  const hasSize = checks.some((c) => c.name === "size_match");
  switch (kind) {
    case "B-tags": answers.tags = "removed"; break;
    case "B-minor": answers[CONDITION_CHECK] = "minor_flaw"; flaws = ["pilling"]; break;
    case "B-worn": answers.worn = "yes"; break;
    case "B-nolabel": if (hasSize) answers.size_match = "no_label"; else answers.tags = "removed"; break;
    case "C-part": answers[checks.find((c) => c.name.startsWith("part:"))!.name] = "missing"; break;
    case "C-repair": answers[CONDITION_CHECK] = "needs_cleaning_or_repair"; flaws = ["broken_zip", "stain"]; break;
    case "C-brand": answers.brand_label = "missing"; break;
    case "C-care": answers.care_label = "missing"; break;
    case "D": answers[CONDITION_CHECK] = "not_sellable"; flaws = ["hole_or_tear"]; break;
    case "X-style": answers.style_match = "no"; break;
    case "X-colour": answers.colour_match = "no"; break;
    case "X-size": answers.size_match = "no"; break;
  }
  return { answers, flaws };
}

async function writeJson(file: string, data: unknown, secret = false) {
  await writeFile(file, JSON.stringify(data, null, 1), { mode: secret ? 0o600 : 0o644 });
  if (secret) await chmod(file, 0o600);
}

async function makePhotos(dir: string) {
  await mkdir(dir, { recursive: true });
  const W = 2400, H = 1800;
  for (let v = 0; v < 8; v++) {
    const noise = randomBytes(W * H * 3);
    const raw = Buffer.alloc(W * H * 3);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const o = (y * W + x) * 3;
        const base = (x / W) * 140 + (y / H) * 80 + v * 12;
        for (let c = 0; c < 3; c++) raw[o + c] = Math.min(255, base + 20 * c + (noise[o + c] % 40));
      }
    }
    let q = 82, buf = await sharp(raw, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: q }).toBuffer();
    while (buf.length > 3.3e6 && q > 30) { q -= 6; buf = await sharp(raw, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: q }).toBuffer(); }
    while (buf.length < 2.7e6 && q < 98) { q += 4; buf = await sharp(raw, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: q }).toBuffer(); }
    await writeFile(path.join(dir, `photo-${v}.jpg`), buf);
  }
}

async function setup(work: string) {
  await mkdir(work, { recursive: true });
  const password = randomBytes(16).toString("hex");
  const platform = { id: "t21-setup", role: "ADMIN" as const, merchantId: null, companyId: null };
  const created = await createCompany(platform, { name: `${PREFIX} Bench Co` });
  if (!created.ok) throw new Error(created.error);
  const companyId = created.companyId;
  const m = await createMerchantAs(platform, { name: `${PREFIX} Bench Merchant`, tier: "CHECK", companyId });
  if (!m.ok) throw new Error(m.error);
  const merchantId = m.merchantId;

  const users = {
    operator: await createUser({ email: "t21-operator@example.com", name: "T21 Operator", role: "OPERATOR", companyId, password }),
    admin: await createUser({ email: "t21-admin@example.com", name: "T21 Merchant Admin", role: "MERCHANT_ADMIN", companyId, password }),
    viewer: await createUser({ email: "t21-viewer@example.com", name: "T21 Merchant Viewer", role: "MERCHANT", merchantId, password }),
  };
  for (const [k, u] of Object.entries(users)) if (!u.ok) throw new Error(`${k}: ${u.error}`);
  await writeJson(path.join(work, "creds.json"), { password, operator: "t21-operator@example.com", admin: "t21-admin@example.com", viewer: "t21-viewer@example.com", companyId, merchantId }, true);

  const prods = products();
  const imp = await importCatalog(merchantId, toCsv(prods));
  if (!imp.ok) throw new Error(JSON.stringify(imp.errors.slice(0, 3)));
  const rows = await prisma.product.findMany({ where: { merchantId } });
  const idBySku = new Map(rows.map((r) => [r.sku, r.id]));

  // Admin upload files: a valid one (the 120 plus two new rows) and one with errors.
  const extra: Prod[] = [121, 122].map((n) => ({ n, sku: `T21-SKU-${n}`, ean: ean13(n), title: `T21 Extra ${n}`, size: "M", colour: "Blue", parts: [] }));
  await writeFile(path.join(work, "catalog-valid.csv"), toCsv([...prods, ...extra]));
  const bad = toCsv(prods.slice(0, 5)).trimEnd().split("\n");
  bad.push("T21-SKU-001,2100000099999,T21 Duplicate,M,Blue,B,C,,", ",12345,,,,,,not a url,", "T21-SKU-BAD,12ab,T21 Bad ean,,,,,http://x.test/a.jpg|nourl,");
  await writeFile(path.join(work, "catalog-errors.csv"), bad.join("\n") + "\n");

  // The 100 garments.
  const kinds: Kind[] = shuffle(MIX.flatMap(([k, n]) => Array<Kind>(n).fill(k)));
  const needs = (k: Kind) => (k === "C-part" ? (p: Prod) => p.parts.length > 0 : k === "X-colour" ? (p: Prod) => !!p.colour : k === "X-size" ? (p: Prod) => !!p.size : () => true);
  const free = shuffle(prods);
  const method: string[] = shuffle([...Array<string>(70).fill("ean"), ...Array<string>(15).fill("sku"), ...Array<string>(10).fill("title")]);
  const garments: Record<string, unknown>[] = [];
  const order = [...kinds.keys()].sort((a, b) => Number(needs(kinds[b]) !== needs("A")) - Number(needs(kinds[a]) !== needs("A")));
  const chosen = new Map<number, Prod>();
  for (const i of order) {
    if (kinds[i] === "U") continue;
    const at = free.findIndex(needs(kinds[i]));
    chosen.set(i, free.splice(at, 1)[0]);
  }
  let mi = 0;
  kinds.forEach((kind, i) => {
    const idx = i + 1;
    if (kind === "U") {
      garments.push({ idx, kind, expectedGrade: "X", method: "notfound", code: `210099900${String(idx).padStart(4, "0")}`, note: `T21 unidentified garment ${idx}: grey top, no labels`, expectedPhotos: 2, orderNumber: null });
      return;
    }
    const p = chosen.get(i)!;
    const checks = buildChecklist({ size: p.size || null, colour: p.colour || null, expectedParts: p.parts });
    const { answers, flaws } = answersFor(kind, checks);
    const answerList = checks.map((c) => ({ checkName: c.name, result: answers[c.name] }));
    if (flaws.length) answerList.push({ checkName: FLAWS_CHECK, result: [...flaws].sort().join(",") });
    const { grade } = gradeItem({ hasProduct: true, answers: answerList });
    const expectedPhotos = requiredShots({ hasProduct: true, answers: answerList }).length;
    const m2 = method[mi++];
    garments.push({
      idx, kind, expectedGrade: grade, method: m2, sku: p.sku, ean: p.ean, title: p.title, productId: idBySku.get(p.sku),
      code: m2 === "ean" ? p.ean : m2 === "sku" ? p.sku : p.title.slice(0, -1),
      answers, flaws, expectedPhotos, orderNumber: `T21-ORD-${String(idx).padStart(4, "0")}`, checkCount: checks.length,
    });
  });
  const want: Record<string, string> = { A: "A", B: "B", C: "C", D: "D", X: "X", U: "X" };
  for (const g of garments) if (want[String(g.kind)[0]] !== g.expectedGrade) throw new Error(`Plan error: ${g.kind} expected ${g.expectedGrade}`);

  // Disturbances, on distinct garments (discards and resumes use ordinary garments; slow 3G takes items 61 to 65).
  const slow = [61, 62, 63, 64, 65];
  const pool = shuffle(garments.filter((g) => !slow.includes(g.idx as number)).map((g) => g.idx as number));
  const take = (n: number, ok: (g: Record<string, unknown>) => boolean = () => true) => {
    const out: number[] = [];
    for (const idx of [...pool]) {
      if (out.length === n) break;
      if (ok(garments[idx - 1])) { out.push(idx); pool.splice(pool.indexOf(idx), 1); }
    }
    return out;
  };
  const ident = (g: Record<string, unknown>) => g.kind !== "U";
  const dist = {
    discard: take(2, (g) => g.kind === "A"),
    abandon: take(2, ident),
    signout: take(1, ident),
    reload: take(3, ident),
    retake: take(3, ident),
    dblCheck: take(3, ident),
    dblFinal: take(2),
    slow3g: slow,
  };
  await writeJson(path.join(work, "plan.json"), { garments, dist });
  await makePhotos(path.join(work, "photos"));
  console.log("setup done:", JSON.stringify({ products: 120, garments: garments.length, ...Object.fromEntries(Object.entries(dist).map(([k, v]) => [k, v.length])) }));
}

async function verify(work: string) {
  const creds = JSON.parse(await readFile(path.join(work, "creds.json"), "utf8"));
  const { garments } = JSON.parse(await readFile(path.join(work, "plan.json"), "utf8"));
  const results: Record<string, { itemId?: string; outcome: string }> = JSON.parse(await readFile(path.join(work, "results.json"), "utf8"));
  const problems: string[] = [];
  const items = await prisma.item.findMany({
    where: { merchantId: creds.merchantId },
    include: { answers: true, photos: true },
  });
  const byId = new Map(items.map((i) => [i.id, i]));
  const storage = getPhotoStorage();
  let saved = 0, discarded = 0, gradeOk = 0, answersOk = 0, photosOk = 0, filesOk = 0;
  for (const g of garments) {
    const r = results[g.idx];
    if (!r) { problems.push(`garment ${g.idx}: not processed`); continue; }
    if (r.outcome === "discarded") {
      discarded++;
      if (r.itemId && byId.has(r.itemId)) problems.push(`garment ${g.idx}: discarded item still in database`);
      continue;
    }
    const item = r.itemId ? byId.get(r.itemId) : undefined;
    if (!item || item.status !== "SAVED") { problems.push(`garment ${g.idx}: not saved (${r.outcome})`); continue; }
    saved++;
    if (item.grade === g.expectedGrade) gradeOk++; else problems.push(`garment ${g.idx}: grade ${item.grade}, expected ${g.expectedGrade} (${g.kind})`);
    const wantAnswers = g.kind === "U" ? 0 : g.checkCount + (g.flaws.length ? 1 : 0);
    const mism = g.kind !== "U" && g.checkCount && item.answers.some((a) => a.checkName !== FLAWS_CHECK && g.answers[a.checkName] !== a.result);
    if (item.answers.length === wantAnswers && !mism) answersOk++; else problems.push(`garment ${g.idx}: answers ${item.answers.length}, expected ${wantAnswers}${mism ? " (values differ)" : ""}`);
    if (item.photos.length === g.expectedPhotos) photosOk++; else problems.push(`garment ${g.idx}: photos ${item.photos.length}, expected ${g.expectedPhotos}`);
    let present = true;
    for (const p of item.photos) if (!(await storage.get(p.filePath))) present = false;
    if (present) filesOk++; else problems.push(`garment ${g.idx}: a photo file is missing`);
    if (g.orderNumber && item.orderNumber !== g.orderNumber) problems.push(`garment ${g.idx}: order number ${item.orderNumber}`);
  }
  const mapped = new Set(Object.values(results).map((r) => r.itemId).filter(Boolean));
  const unmapped = items.filter((i) => !mapped.has(i.id));
  if (unmapped.length) problems.push(`${unmapped.length} item row(s) in the database that no garment accounts for (${unmapped.map((i) => i.status).join(",")})`);
  const orders = items.map((i) => i.orderNumber).filter(Boolean);
  if (new Set(orders).size !== orders.length) problems.push("duplicate order numbers");
  const inProgress = items.filter((i) => i.status !== "SAVED").length;

  // Orphans: files under storage/photos with no photo row, across the whole database.
  const root = path.resolve(process.env.PHOTO_STORAGE_DIR ?? "storage");
  const rowsAll = new Set((await prisma.photo.findMany({ select: { filePath: true } })).map((p) => p.filePath));
  const files: string[] = [];
  const walk = async (d: string) => {
    for (const e of await readdir(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) await walk(f); else files.push(path.relative(root, f));
    }
  };
  await walk(root);
  const orphans = files.filter((f) => !rowsAll.has(f));
  const strays = [...rowsAll].filter((f) => !files.includes(f));
  if (orphans.length) problems.push(`${orphans.length} orphan photo file(s): ${orphans.slice(0, 3).join(", ")}`);
  if (strays.length) problems.push(`${strays.length} photo row(s) without a file`);
  const out = { garments: garments.length, saved, discarded, inProgress, gradeOk, answersOk, photosOk, filesOk, itemRows: items.length, photoRowsAll: rowsAll.size, filesAll: files.length, orphans: orphans.length, problems };
  await writeJson(path.join(work, "verify.json"), out);
  console.log(JSON.stringify({ ...out, problems: problems.length ? problems.slice(0, 15) : [] }));
}

// After an aborted rehearsal run: removes the T21 items still in progress, with their photo files.
async function dropOpen(work: string) {
  const creds = JSON.parse(await readFile(path.join(work, "creds.json"), "utf8"));
  const open = await prisma.item.findMany({ where: { merchantId: creds.merchantId, status: "IN_PROGRESS" }, include: { photos: true } });
  const storage = getPhotoStorage();
  for (const i of open) {
    for (const p of i.photos) await storage.delete(p.filePath);
    await prisma.item.delete({ where: { id: i.id } });
  }
  console.log("dropped open items:", open.length);
}

async function clean(work: string) {
  const c = await cleanupTestRows(matchScratchPrefix(PREFIX));
  console.log("deleted:", JSON.stringify(c));
  await rm(path.join(work, "creds.json"), { force: true });
}

async function main() {
  const [cmd, work] = process.argv.slice(2);
  if (!work) throw new Error("usage: bench-setup.ts setup|verify|clean <workDir>");
  if (cmd === "setup") await setup(work);
  else if (cmd === "drop-open") await dropOpen(work);
  else if (cmd === "photos") await makePhotos(path.join(work, "photos"));
  else if (cmd === "verify") await verify(work);
  else if (cmd === "clean") await clean(work);
  else throw new Error("unknown command");
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
