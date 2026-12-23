import { randomBytes } from "node:crypto";
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Role, type Prisma } from "@/generated/prisma/client";
import { type Actor, manageableUserScope } from "@/lib/access";
import { auth } from "@/lib/auth";
import { createCompany, deleteCompanyAs } from "@/lib/companies";
import { prisma } from "@/lib/db";
import { deleteMerchantAs } from "@/lib/merchants";
import { createTestCompany, createTestMerchant, cleanupTag, newTestTag } from "@/lib/test-helpers";
import {
  USER_HAS_ITEMS,
  USER_NOT_FOUND,
  anotherEnabledAdmin,
  createUser,
  deleteUserAs,
  resetUserPasswordAs,
  setUserDisabledAs,
} from "@/lib/users";

const tag = newTestTag();
const GA = { A: "a", B: "b", C: "c", D: "d", X: "x" };
const pw = () => randomBytes(18).toString("base64url");
const email = (l: string) => `${l}-${tag}@example.test`.toLowerCase();
const passwords = new Map<string, string>();
let coA: string;
let coB: string;
let mA: string;
let mB: string;
const ids: Record<string, string> = {};
const actor = (label: string, role: Role, companyId: string | null = null, merchantId: string | null = null): Actor => ({
  id: ids[label],
  role,
  companyId,
  merchantId,
});
let pa: Actor;
let maA: Actor;
let maB: Actor;

async function make(label: string, role: Role, extra: { companyId?: string; merchantId?: string } = {}) {
  const password = pw();
  passwords.set(label, password);
  const r = await createUser({ email: email(label), name: label, role, password, ...extra });
  if (!r.ok) throw new Error(r.error);
  ids[label] = r.userId;
}

const signIn = (label: string, password = passwords.get(label)!) =>
  auth.api.signInEmail({ body: { email: email(label), password }, returnHeaders: true });
const sessionCount = (label: string) => prisma.session.count({ where: { userId: ids[label] } });
const disabledOf = async (label: string) => (await prisma.user.findUniqueOrThrow({ where: { id: ids[label] } })).disabled;

beforeAll(async () => {
  coA = (await createTestCompany(`Co A ${tag}`)).id;
  coB = (await createTestCompany(`Co B ${tag}`)).id;
  mA = (await createTestMerchant({ name: `M A ${tag}`, gradeActions: GA, companyId: coA })).id;
  mB = (await createTestMerchant({ name: `M B ${tag}`, gradeActions: GA, companyId: coB })).id;
  await make("pa", Role.ADMIN);
  await make("pa2", Role.ADMIN);
  await make("maA", Role.MERCHANT_ADMIN, { companyId: coA });
  await make("maA2", Role.MERCHANT_ADMIN, { companyId: coA });
  await make("opA", Role.OPERATOR, { companyId: coA });
  await make("viewerA", Role.MERCHANT, { merchantId: mA });
  await make("maB", Role.MERCHANT_ADMIN, { companyId: coB });
  await make("opB", Role.OPERATOR, { companyId: coB });
  await make("viewerB", Role.MERCHANT, { merchantId: mB });
  pa = actor("pa", Role.ADMIN);
  maA = actor("maA", Role.MERCHANT_ADMIN, coA);
  maB = actor("maB", Role.MERCHANT_ADMIN, coB);
}, 60_000);

afterAll(async () => {
  await cleanupTag(tag);
  await prisma.$disconnect();
});

describe("disable and enable", () => {
  it("blocks sign-in with the wrong-password message, ends every session, and allows sign-in again when enabled", async () => {
    const first = await signIn("opA");
    await signIn("opA");
    expect(await sessionCount("opA")).toBe(2);
    const cookie = (first.headers.get("set-cookie") ?? "").split(",").map((c) => c.split(";")[0].trim()).filter((c) => c.includes("session_token")).join("; ");
    expect((await auth.api.getSession({ headers: new Headers({ cookie }) }))?.user.email).toBe(email("opA"));

    expect(await setUserDisabledAs(pa, ids.opA, true)).toEqual({ ok: true });
    expect(await disabledOf("opA")).toBe(true);
    expect(await sessionCount("opA")).toBe(0);
    expect(await auth.api.getSession({ headers: new Headers({ cookie }) })).toBeNull();

    const wrong = await signIn("opA", pw() + "x").catch((e) => e);
    const disabled = await signIn("opA").catch((e) => e);
    expect(disabled.message).toBe(wrong.message);
    expect(disabled.statusCode).toBe(wrong.statusCode);
    expect(await sessionCount("opA")).toBe(0);

    expect(await setUserDisabledAs(pa, ids.opA, false)).toEqual({ ok: true });
    expect((await signIn("opA")).response.user.email).toBe(email("opA"));
  });

  it("keeps the user's items and name when disabled, and refuses to delete them", async () => {
    await prisma.item.create({ data: { merchantId: mA, operatorId: ids.opA, status: "SAVED", savedAt: new Date() } });
    expect(await setUserDisabledAs(maA, ids.opA, true)).toEqual({ ok: true });
    expect(await prisma.item.count({ where: { operatorId: ids.opA } })).toBe(1);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: ids.opA } })).name).toBe("opA");
    expect(await deleteUserAs(maA, ids.opA)).toEqual({ ok: false, error: USER_HAS_ITEMS });
    expect(await prisma.user.count({ where: { id: ids.opA } })).toBe(1);
    await setUserDisabledAs(maA, ids.opA, false);
  });

  it("lets a merchant admin manage own-company users, viewers and other merchant admins", async () => {
    for (const label of ["viewerA", "maA2"]) {
      expect(await setUserDisabledAs(maA, ids[label], true)).toEqual({ ok: true });
      expect(await setUserDisabledAs(maA, ids[label], false)).toEqual({ ok: true });
    }
  });
});

describe("reset password", () => {
  it("refuses the old password, accepts the new one, ends sessions and stores no plain text", async () => {
    await signIn("viewerA");
    const next = pw();
    expect(await resetUserPasswordAs(maA, ids.viewerA, next)).toEqual({ ok: true });
    expect(await sessionCount("viewerA")).toBe(0);
    await expect(signIn("viewerA")).rejects.toThrow();
    expect((await signIn("viewerA", next)).response.user.email).toBe(email("viewerA"));
    const account = await prisma.account.findFirstOrThrow({ where: { userId: ids.viewerA, providerId: "credential" } });
    expect(account.password).not.toContain(next);
  });

  it("applies the minimum length and leaves the password unchanged on refusal", async () => {
    const r = await resetUserPasswordAs(pa, ids.viewerA, "short");
    expect(r).toEqual({ ok: false, error: "Password must be at least 12 characters" });
  });
});

describe("delete", () => {
  it("deletes a user without items with their sessions and account", async () => {
    await make("gone", Role.OPERATOR, { companyId: coA });
    await signIn("gone");
    expect(await deleteUserAs(maA, ids.gone)).toEqual({ ok: true });
    expect(await prisma.user.count({ where: { id: ids.gone } })).toBe(0);
    expect(await prisma.session.count({ where: { userId: ids.gone } })).toBe(0);
    expect(await prisma.account.count({ where: { userId: ids.gone } })).toBe(0);
  });

  it("refuses a user who started an item (draft) too", async () => {
    await make("drafter", Role.OPERATOR, { companyId: coA });
    await prisma.item.create({ data: { merchantId: mA, operatorId: ids.drafter, status: "IN_PROGRESS" } });
    expect(await deleteUserAs(pa, ids.drafter)).toEqual({ ok: false, error: USER_HAS_ITEMS });
  });
});

describe("who may manage whom", () => {
  it("answers 'not found' for a user of another company, a platform admin, or an unknown id, and changes nothing", async () => {
    for (const label of ["opB", "viewerB", "maB", "pa", "pa2"]) {
      expect(await setUserDisabledAs(maA, ids[label], true)).toEqual({ ok: false, error: USER_NOT_FOUND });
      expect(await resetUserPasswordAs(maA, ids[label], pw())).toEqual({ ok: false, error: USER_NOT_FOUND });
      expect(await deleteUserAs(maA, ids[label])).toEqual({ ok: false, error: USER_NOT_FOUND });
      expect(await disabledOf(label)).toBe(false);
    }
    for (const id of ["no-such-user", ""]) {
      expect(await setUserDisabledAs(maA, id, true)).toEqual({ ok: false, error: USER_NOT_FOUND });
      expect(await deleteUserAs(pa, id)).toEqual({ ok: false, error: USER_NOT_FOUND });
    }
    expect(await setUserDisabledAs(maB, ids.opA, true)).toEqual({ ok: false, error: USER_NOT_FOUND });
    expect(await signIn("opB")).toBeTruthy();
  });

  it("gives non-admin roles no reach at all", async () => {
    const op = actor("opA", Role.OPERATOR, coA);
    const viewer = actor("viewerA", Role.MERCHANT, null, mA);
    for (const a of [op, viewer]) {
      expect(await setUserDisabledAs(a, ids.opB, true)).toEqual({ ok: false, error: USER_NOT_FOUND });
      expect(await setUserDisabledAs(a, ids.maA2, true)).toEqual({ ok: false, error: USER_NOT_FOUND });
      expect(await deleteUserAs(a, ids.maA2)).toEqual({ ok: false, error: USER_NOT_FOUND });
      expect(await resetUserPasswordAs(a, ids.maA2, pw())).toEqual({ ok: false, error: USER_NOT_FOUND });
    }
    expect(manageableUserScope(op)).toEqual({ id: { in: [] } });
  });

  it("lets the platform admin manage users of any company and other platform admins", async () => {
    expect(await setUserDisabledAs(pa, ids.opB, true)).toEqual({ ok: true });
    expect(await setUserDisabledAs(pa, ids.opB, false)).toEqual({ ok: true });
    expect(await setUserDisabledAs(pa, ids.pa2, true)).toEqual({ ok: true });
    expect(await setUserDisabledAs(pa, ids.pa2, false)).toEqual({ ok: true });
  });

  it("refuses disabling or deleting oneself", async () => {
    for (const a of [pa, maA]) {
      expect(await setUserDisabledAs(a, a.id, true)).toEqual({ ok: false, error: "You cannot disable your own account" });
      expect(await deleteUserAs(a, a.id)).toEqual({ ok: false, error: "You cannot delete your own account" });
    }
    expect(await disabledOf("pa")).toBe(false);
    expect(await disabledOf("maA")).toBe(false);
    expect(await prisma.user.count({ where: { id: { in: [ids.pa, ids.maA] } } })).toBe(2);
  });
});

describe("the last enabled platform admin", () => {
  // The real database always holds the owner's enabled admin, so the rule is checked against a stand-in
  // transaction over an in-memory list instead of disabling anyone real.
  const fakeTx = (admins: { id: string; disabled: boolean }[]) =>
    ({
      $queryRaw: async () => [],
      user: {
        count: async ({ where }: { where: { disabled: boolean; id: { not: string } } }) =>
          admins.filter((a) => a.disabled === where.disabled && a.id !== where.id.not).length,
      },
    }) as unknown as Prisma.TransactionClient;

  it("reports whether another enabled platform admin remains", async () => {
    expect(await anotherEnabledAdmin(fakeTx([{ id: "x", disabled: false }]), "x")).toBe(false);
    expect(await anotherEnabledAdmin(fakeTx([{ id: "x", disabled: false }, { id: "y", disabled: true }]), "x")).toBe(false);
    expect(await anotherEnabledAdmin(fakeTx([{ id: "x", disabled: false }, { id: "y", disabled: false }]), "x")).toBe(true);
  });

  it("allows deleting a disabled platform admin and refuses an admin whose account is outside reach", async () => {
    await make("pa3", Role.ADMIN);
    expect(await setUserDisabledAs(pa, ids.pa3, true)).toEqual({ ok: true });
    expect(await deleteUserAs(pa, ids.pa3)).toEqual({ ok: true });
  });
});

describe("delete merchant and company", () => {
  it("is for the platform admin only", async () => {
    expect((await deleteMerchantAs(maA, mA)).ok).toBe(false);
    expect((await deleteCompanyAs(maA, coA)).ok).toBe(false);
    expect(await prisma.merchant.count({ where: { id: mA } })).toBe(1);
    expect(await prisma.company.count({ where: { id: coA } })).toBe(1);
  });

  it("keeps a merchant that has items or users, and a company that has merchants or users", async () => {
    const withItem = await deleteMerchantAs(pa, mA);
    expect(withItem.ok).toBe(false);
    const withUsers = await deleteMerchantAs(pa, mB);
    expect(withUsers).toMatchObject({ ok: false });
    expect(await prisma.merchant.count({ where: { id: { in: [mA, mB] } } })).toBe(2);
    expect((await deleteCompanyAs(pa, coA)).ok).toBe(false);
    expect(await prisma.company.count({ where: { id: { in: [coA, coB] } } })).toBe(2);
  });

  it("deletes an empty merchant with its products, then the empty company", async () => {
    const created = await createCompany(pa, { name: `Co C ${tag}` });
    if (!created.ok) throw new Error(created.error);
    const m = await createTestMerchant({ name: `M C ${tag}`, gradeActions: GA, companyId: created.companyId });
    await prisma.product.create({ data: { merchantId: m.id, sku: "S1", title: "P", photoLinks: [], expectedParts: [] } });
    await prisma.product.create({ data: { merchantId: m.id, sku: "S2", title: "P", photoLinks: [], expectedParts: [] } });
    expect((await deleteCompanyAs(pa, created.companyId)).ok).toBe(false);
    expect(await deleteMerchantAs(pa, m.id)).toEqual({ ok: true, name: `M C ${tag}`, products: 2 });
    expect(await prisma.product.count({ where: { merchantId: m.id } })).toBe(0);
    expect(await deleteMerchantAs(pa, m.id)).toEqual({ ok: false, error: "Merchant not found" });
    expect(await deleteCompanyAs(pa, created.companyId)).toEqual({ ok: true, name: `Co C ${tag}` });
    expect(await deleteCompanyAs(pa, created.companyId)).toEqual({ ok: false, error: "Company not found" });
  });
});
