import { Grade, Role } from "@/generated/prisma/client";
import { CONDITION_CHECK, NO_FLAWS, PART_PREFIX, buildChecklist, validateAnswers } from "@/lib/checklist";
import { gradeItem } from "@/lib/grading";
import { requiredShots } from "@/lib/photos/shots";

export const DEMO_EMAIL_DOMAIN = "demo.test";
export const DEMO_COMPANY_NAMES = ["Nordic Outfitters", "Urban Thread"] as const;

export const isDemoEmail = (email: string): boolean => /@([a-z0-9-]+\.)*demo\.test$/i.test(email.trim());

export type MerchantKey = "tallinn" | "riga" | "urban";
export type UserKey = "bench" | "ops" | "manager";

export type DemoMerchant = {
  key: MerchantKey;
  company: (typeof DEMO_COMPANY_NAMES)[number];
  name: string;
  tier: "CHECK" | "PREPARE" | "LIST_READY";
  csv: string;
  inactiveSkus: string[];
  actions: Record<"A" | "B" | "C" | "D" | "X", string>;
};

export const DEMO_MERCHANTS: DemoMerchant[] = [
  {
    key: "tallinn",
    company: "Nordic Outfitters",
    name: "Tallinn Store",
    tier: "PREPARE",
    csv: "nordic-tallinn-store.csv",
    inactiveSkus: ["NO-OC-CAM-L", "NO-SW-CRE-L", "NO-JN-IND-34"],
    actions: {
      A: "Restock on the shop floor",
      B: "Restock at a 20% discount",
      C: "Send to the in-house tailor for repair or cleaning",
      D: "Recycle through the textile partner",
      X: "Hold for 14 days for the merchant's decision",
    },
  },
  {
    key: "riga",
    company: "Nordic Outfitters",
    name: "Riga Store",
    tier: "CHECK",
    csv: "nordic-riga-store.csv",
    inactiveSkus: [],
    actions: {
      A: "Restock",
      B: "Restock at a 30% discount",
      C: "Return to Tallinn for cleaning",
      D: "Donate to the charity partner",
      X: "Photograph and ask head office",
    },
  },
  {
    key: "urban",
    company: "Urban Thread",
    name: "Online Shop",
    tier: "LIST_READY",
    csv: "urban-thread-online-shop.csv",
    inactiveSkus: [],
    actions: {
      A: "List on the web shop today",
      B: "Send to the outlet",
      C: "Send to the refurbish partner, relist in 10 days",
      D: "Write off and recycle",
      X: "Quarantine shelf, contact support",
    },
  },
];

export type DemoUser = {
  email: string;
  name: string;
  role: Role;
  company: (typeof DEMO_COMPANY_NAMES)[number] | null;
  merchant: MerchantKey | null;
  userKey?: UserKey;
  companyKey?: "nordic" | "urban";
};

const d = (local: string, sub: string | null) => `${local}@${sub ? `${sub}.` : ""}${DEMO_EMAIL_DOMAIN}`;

export const DEMO_USERS: DemoUser[] = [
  { email: d("manager", "nordic"), name: "Nordic Manager", role: Role.MERCHANT_ADMIN, company: "Nordic Outfitters", merchant: null, userKey: "manager", companyKey: "nordic" },
  { email: d("bench", "nordic"), name: "Nordic Bench Operator", role: Role.OPERATOR, company: "Nordic Outfitters", merchant: null, userKey: "bench", companyKey: "nordic" },
  { email: d("viewer.tallinn", "nordic"), name: "Tallinn Viewer", role: Role.MERCHANT, company: null, merchant: "tallinn" },
  { email: d("viewer.riga", "nordic"), name: "Riga Viewer", role: Role.MERCHANT, company: null, merchant: "riga" },
  { email: d("manager", "urban"), name: "Urban Manager", role: Role.MERCHANT_ADMIN, company: "Urban Thread", merchant: null, userKey: "manager", companyKey: "urban" },
  { email: d("bench", "urban"), name: "Urban Bench Operator", role: Role.OPERATOR, company: "Urban Thread", merchant: null, userKey: "bench", companyKey: "urban" },
  { email: d("viewer.online", "urban"), name: "Online Shop Viewer", role: Role.MERCHANT, company: null, merchant: "urban" },
  { email: d("ops", null), name: "Platform Operator", role: Role.OPERATOR, company: null, merchant: null, userKey: "ops" },
];

export const companyKeyOf = (m: MerchantKey): "nordic" | "urban" => (m === "urban" ? "urban" : "nordic");

export function userEmail(companyKey: "nordic" | "urban" | null, key: UserKey): string {
  const user = DEMO_USERS.find((u) => u.userKey === key && (key === "ops" ? true : u.companyKey === companyKey));
  if (!user) throw new Error(`No demo user ${key} for ${companyKey}`);
  return user.email;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(list: T[], rand: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export type ProductLite = {
  sku: string;
  title: string;
  size: string | null;
  colour: string | null;
  expectedParts: string[];
};

export type Scenario =
  | "A"
  | "B_TAGS"
  | "B_MINOR"
  | "B_WORN"
  | "B_NO_SIZE_LABEL"
  | "C_REPAIR"
  | "C_PART"
  | "C_CARE_LABEL"
  | "D_NOT_SELLABLE"
  | "X_WRONG_SIZE"
  | "X_WRONG_COLOUR"
  | "UNIDENTIFIED";

const MIX: Record<MerchantKey, Partial<Record<"A" | "B" | "C" | "D" | "XW" | "UN", number>>> = {
  tallinn: { A: 20, B: 18, C: 8, D: 2, XW: 1, UN: 3 },
  riga: { A: 2, B: 2, C: 1, UN: 1 },
  urban: { A: 2, B: 2, C: 1, D: 1, XW: 1, UN: 1 },
};

const B_CYCLE: Scenario[] = ["B_TAGS", "B_MINOR", "B_WORN", "B_MINOR", "B_NO_SIZE_LABEL", "B_TAGS"];
const C_CYCLE: Scenario[] = ["C_REPAIR", "C_PART", "C_CARE_LABEL"];
const MINOR_FLAWS = [["pilling"], ["stain"], ["missing_button"], ["odour"], ["stain", "pilling"]];
const REPAIR_FLAWS = [["stain"], ["odour"], ["hole_or_tear"], ["broken_zip"], ["stain", "odour"]];
const BAD_FLAWS = [["hole_or_tear"], ["broken_zip", "stain"], ["stain", "odour"]];

const NOTES = [
  "Customer says it shrank in the wash",
  "Parcel arrived with a torn bag",
  "Smells of smoke",
  "Returned after 28 days",
  "Looks worn at the cuffs",
  "Gift, customer had no receipt",
  "Zip sticks halfway",
  "Packed together with another return",
];

const UNIDENTIFIED_NOTES = [
  "Black wool coat, brand label cut out, size unreadable",
  "Striped cotton shirt, no tags, looks like a men's medium",
  "Green knitted jumper, handmade look, no labels at all",
  "Grey fleece vest with a faded logo, not in the catalog",
  "Red satin blouse, label in Italian only, no hang tag",
];

export type PlannedItem = {
  merchant: MerchantKey;
  scenario: Scenario;
  userKey: UserKey;
  product: ProductLite | null;
  answers: Record<string, string>;
  flaws: string[];
  note: string | null;
  orderNumber: string | null;
  shots: string[];
  grade: Grade;
  reasons: string[];
  scannedAt: Date;
  savedAt: Date;
};

function baseAnswers(product: ProductLite): Record<string, string> {
  const answers: Record<string, string> = {};
  for (const check of buildChecklist(product)) {
    answers[check.name] = check.options[0].value;
  }
  answers.tags = "attached";
  answers.worn = "no";
  answers[CONDITION_CHECK] = NO_FLAWS;
  answers.style_match = "yes";
  if ("colour_match" in answers) answers.colour_match = "yes";
  if ("size_match" in answers) answers.size_match = "yes";
  answers.brand_label = "present";
  answers.care_label = "present";
  for (const p of product.expectedParts) answers[`${PART_PREFIX}${p}`] = "present";
  return answers;
}

export function applyScenario(
  scenario: Scenario,
  product: ProductLite,
  variant: number,
): { answers: Record<string, string>; flaws: string[] } {
  const answers = baseAnswers(product);
  let flaws: string[] = [];
  switch (scenario) {
    case "B_TAGS":
      answers.tags = "removed";
      break;
    case "B_MINOR":
      answers[CONDITION_CHECK] = "minor_flaw";
      flaws = MINOR_FLAWS[variant % MINOR_FLAWS.length];
      break;
    case "B_WORN":
      answers.worn = "yes";
      break;
    case "B_NO_SIZE_LABEL":
      answers.size_match = "no_label";
      break;
    case "C_REPAIR":
      answers[CONDITION_CHECK] = "needs_cleaning_or_repair";
      flaws = REPAIR_FLAWS[variant % REPAIR_FLAWS.length];
      break;
    case "C_PART":
      answers[`${PART_PREFIX}${product.expectedParts[0]}`] = "missing";
      break;
    case "C_CARE_LABEL":
      answers.care_label = "missing";
      break;
    case "D_NOT_SELLABLE":
      answers[CONDITION_CHECK] = "not_sellable";
      flaws = BAD_FLAWS[variant % BAD_FLAWS.length];
      break;
    case "X_WRONG_SIZE":
      answers.size_match = "no";
      break;
    case "X_WRONG_COLOUR":
      answers.colour_match = "no";
      break;
  }
  return { answers, flaws };
}

export type PlanOptions = {
  now: Date;
  monthStart: Date;
  catalogs: Record<MerchantKey, ProductLite[]>;
  seed?: number;
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const SPAN_DAYS = 42;

function pickTimestamp(rand: () => number, now: Date): Date {
  const days = Math.floor(SPAN_DAYS * rand() ** 2);
  if (days === 0) return new Date(now.getTime() - (30 + Math.floor(rand() * 270)) * 60_000);
  const t = new Date(now.getTime() - days * DAY);
  t.setUTCHours(6 + Math.floor(rand() * 10), Math.floor(rand() * 60), Math.floor(rand() * 60), 0);
  return t;
}

export function buildItemPlan(options: PlanOptions): PlannedItem[] {
  const rand = mulberry32(options.seed ?? 20260101);
  const { now, monthStart, catalogs } = options;
  const out: PlannedItem[] = [];
  let unidentifiedIndex = 0;

  for (const merchant of ["tallinn", "riga", "urban"] as MerchantKey[]) {
    const mix = MIX[merchant];
    const scenarios: Scenario[] = [];
    let b = 0;
    let c = 0;
    for (let i = 0; i < (mix.A ?? 0); i++) scenarios.push("A");
    for (let i = 0; i < (mix.B ?? 0); i++) scenarios.push(B_CYCLE[b++ % B_CYCLE.length]);
    for (let i = 0; i < (mix.C ?? 0); i++) scenarios.push(C_CYCLE[c++ % C_CYCLE.length]);
    for (let i = 0; i < (mix.D ?? 0); i++) scenarios.push("D_NOT_SELLABLE");
    for (let i = 0; i < (mix.XW ?? 0); i++) scenarios.push(merchant === "urban" ? "X_WRONG_COLOUR" : "X_WRONG_SIZE");
    for (let i = 0; i < (mix.UN ?? 0); i++) scenarios.push("UNIDENTIFIED");

    const active = catalogs[merchant];
    const withParts = active.filter((p) => p.expectedParts.length > 0);
    const productOrder = shuffle(active, rand);
    let productCursor = 0;

    shuffle(scenarios, rand).forEach((scenario, k) => {
      const product =
        scenario === "UNIDENTIFIED"
          ? null
          : scenario === "C_PART"
            ? withParts[Math.floor(rand() * withParts.length)]
            : productOrder[productCursor++ % productOrder.length];
      const planned = product ? applyScenario(scenario, product, k) : { answers: {}, flaws: [] };

      let timestamp: Date;
      if (merchant === "tallinn" && k < 6) {
        const offset = (1 + Math.floor(rand() * 38)) * HOUR;
        const t = k < 3 ? monthStart.getTime() - offset : monthStart.getTime() + offset;
        timestamp = new Date(Math.min(t, now.getTime() - 2 * HOUR));
      } else if (merchant !== "tallinn" && k < 3) {
        timestamp = new Date(now.getTime() - Math.floor(rand() * 10 * DAY));
        timestamp.setUTCHours(6 + Math.floor(rand() * 10), Math.floor(rand() * 60), 0, 0);
        if (timestamp.getTime() > now.getTime() - HOUR) timestamp = new Date(now.getTime() - (2 + k) * HOUR);
      } else {
        timestamp = pickTimestamp(rand, now);
      }
      const savedAt = new Date(Math.min(timestamp.getTime() + (3 + Math.floor(rand() * 12)) * 60_000, now.getTime() - 60_000));

      const userKey: UserKey = k % 10 === 3 ? "ops" : k % 26 === 5 ? "manager" : "bench";
      const noteRoll = rand();
      const orderRoll = rand();
      const note =
        scenario === "UNIDENTIFIED"
          ? UNIDENTIFIED_NOTES[unidentifiedIndex++ % UNIDENTIFIED_NOTES.length]
          : noteRoll < 0.2
            ? NOTES[Math.floor(rand() * NOTES.length)]
            : null;
      const orderNumber = scenario !== "UNIDENTIFIED" && orderRoll < 0.5 ? `ORD-${10000 + Math.floor(rand() * 89999)}` : null;

      let shots = ["front", "back"];
      let result = gradeItem({ hasProduct: false, answers: [] });
      if (product) {
        const validated = validateAnswers(buildChecklist(product), planned.answers, planned.flaws);
        if (!validated.ok) throw new Error(`Demo plan produced invalid answers for ${product.sku}: ${validated.error}`);
        shots = requiredShots({ hasProduct: true, answers: validated.answers });
        result = gradeItem({ hasProduct: true, answers: validated.answers });
      }
      out.push({
        merchant,
        scenario,
        userKey,
        product,
        answers: planned.answers,
        flaws: planned.flaws,
        note,
        orderNumber,
        shots,
        grade: result.grade,
        reasons: result.reasons,
        scannedAt: timestamp,
        savedAt,
      });
    });
  }
  return out;
}
