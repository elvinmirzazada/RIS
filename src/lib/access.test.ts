import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Role } from "@/generated/prisma/client";
import {
  type Actor,
  assignableRoles,
  canAccessMerchant,
  canManageCompany,
  canManageMerchant,
  listAccessibleMerchants,
  merchantScope,
  userScope,
} from "@/lib/access";
import { prisma } from "@/lib/db";
import { createTestCompany, createTestMerchant, cleanupTag, newTestTag } from "@/lib/test-helpers";

const tag = newTestTag();
let coA: string;
let coB: string;
let a1: string;
let a2: string;
let b1: string;

const actor = (role: Role, extra: Partial<Actor> = {}): Actor => ({ id: "x", role, merchantId: null, companyId: null, ...extra });

beforeAll(async () => {
  coA = (await createTestCompany(`Acc A ${tag}`)).id;
  coB = (await createTestCompany(`Acc B ${tag}`)).id;
  a1 = (await createTestMerchant({ name: `Acc a1 ${tag}`, gradeActions: {}, companyId: coA })).id;
  a2 = (await createTestMerchant({ name: `Acc a2 ${tag}`, gradeActions: {}, companyId: coA })).id;
  b1 = (await createTestMerchant({ name: `Acc b1 ${tag}`, gradeActions: {}, companyId: coB })).id;
});

afterAll(async () => {
  await cleanupTag(tag);
  await prisma.$disconnect();
});

const visible = async (a: Actor) =>
  (await prisma.merchant.findMany({ where: { AND: [merchantScope(a), { id: { in: [a1, a2, b1] } }] }, select: { id: true } }))
    .map((m) => m.id)
    .sort();

describe("merchantScope", () => {
  it("lets a platform admin and a platform operator see every merchant", async () => {
    expect(await visible(actor(Role.ADMIN))).toEqual([a1, a2, b1].sort());
    expect(await visible(actor(Role.OPERATOR))).toEqual([a1, a2, b1].sort());
  });
  it("limits a merchant admin and a company operator to the company", async () => {
    expect(await visible(actor(Role.MERCHANT_ADMIN, { companyId: coA }))).toEqual([a1, a2].sort());
    expect(await visible(actor(Role.OPERATOR, { companyId: coB }))).toEqual([b1]);
  });
  it("limits a merchant viewer to the own merchant", async () => {
    expect(await visible(actor(Role.MERCHANT, { merchantId: a2 }))).toEqual([a2]);
  });
  it("matches nothing for an actor with a missing company or merchant", async () => {
    expect(await visible(actor(Role.MERCHANT_ADMIN))).toEqual([]);
    expect(await visible(actor(Role.MERCHANT))).toEqual([]);
    expect(merchantScope(actor(Role.MERCHANT_ADMIN))).not.toEqual({});
    expect(merchantScope(actor(Role.MERCHANT))).not.toEqual({});
  });
});

describe("userScope", () => {
  it("is open for a platform admin, company-limited for a merchant admin, and empty for the rest", () => {
    expect(userScope(actor(Role.ADMIN))).toEqual({});
    expect(userScope(actor(Role.MERCHANT_ADMIN, { companyId: coA }))).toEqual({
      OR: [{ companyId: coA }, { merchant: { is: { companyId: coA } } }],
    });
    for (const a of [
      actor(Role.MERCHANT_ADMIN),
      actor(Role.OPERATOR),
      actor(Role.OPERATOR, { companyId: coA }),
      actor(Role.MERCHANT, { merchantId: a1 }),
    ]) {
      expect(userScope(a)).toEqual({ id: { in: [] } });
    }
  });
});

describe("access checks", () => {
  it("lists accessible merchants with the company name", async () => {
    const list = await listAccessibleMerchants(actor(Role.MERCHANT_ADMIN, { companyId: coA }));
    expect(list.map((m) => m.id).sort()).toEqual([a1, a2].sort());
    expect(list[0].companyName).toBe(`Acc A ${tag}`);
  });
  it("canAccessMerchant follows the scope", async () => {
    expect(await canAccessMerchant(actor(Role.OPERATOR, { companyId: coA }), a1)).toBe(true);
    expect(await canAccessMerchant(actor(Role.OPERATOR, { companyId: coA }), b1)).toBe(false);
    expect(await canAccessMerchant(actor(Role.OPERATOR), b1)).toBe(true);
    expect(await canAccessMerchant(actor(Role.MERCHANT, { merchantId: a1 }), a2)).toBe(false);
    expect(await canAccessMerchant(actor(Role.ADMIN), "missing")).toBe(false);
  });
  it("canManageMerchant works across companies", async () => {
    const ma = actor(Role.MERCHANT_ADMIN, { companyId: coA });
    expect(await canManageMerchant(ma, a1)).toBe(true);
    expect(await canManageMerchant(ma, b1)).toBe(false);
    expect(await canManageMerchant(actor(Role.ADMIN), b1)).toBe(true);
    expect(await canManageMerchant(actor(Role.ADMIN), "missing")).toBe(false);
    expect(await canManageMerchant(actor(Role.MERCHANT_ADMIN), a1)).toBe(false);
    expect(await canManageMerchant(actor(Role.OPERATOR, { companyId: coA }), a1)).toBe(false);
    expect(await canManageMerchant(actor(Role.MERCHANT, { merchantId: a1 }), a1)).toBe(false);
  });
  it("canManageCompany", () => {
    expect(canManageCompany(actor(Role.ADMIN), coB)).toBe(true);
    expect(canManageCompany(actor(Role.MERCHANT_ADMIN, { companyId: coA }), coA)).toBe(true);
    expect(canManageCompany(actor(Role.MERCHANT_ADMIN, { companyId: coA }), coB)).toBe(false);
    expect(canManageCompany(actor(Role.MERCHANT_ADMIN), coA)).toBe(false);
    expect(canManageCompany(actor(Role.OPERATOR, { companyId: coA }), coA)).toBe(false);
  });
  it("assignableRoles", () => {
    expect(assignableRoles(actor(Role.ADMIN)).sort()).toEqual(
      [Role.ADMIN, Role.MERCHANT_ADMIN, Role.OPERATOR, Role.MERCHANT].sort(),
    );
    expect(assignableRoles(actor(Role.MERCHANT_ADMIN, { companyId: coA })).sort()).toEqual(
      [Role.MERCHANT_ADMIN, Role.OPERATOR, Role.MERCHANT].sort(),
    );
    expect(assignableRoles(actor(Role.OPERATOR))).toEqual([]);
    expect(assignableRoles(actor(Role.MERCHANT))).toEqual([]);
  });
});
