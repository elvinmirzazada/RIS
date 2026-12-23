import { randomBytes } from "node:crypto";
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createTestMerchant, cleanupTag, newTestTag } from "@/lib/test-helpers";
import { createUser } from "@/lib/users";

const tag = newTestTag();
const email = `test-${tag}@example.test`;
const password = randomBytes(18).toString("base64url");
let merchantId: string;

afterAll(async () => {
  await cleanupTag(tag);
  await prisma.$disconnect();
});

describe("createUser", () => {
  it("creates a user that can sign in with the right password only", async () => {
    const merchant = await createTestMerchant({ name: `Test ${tag}`, gradeActions: {} });
    merchantId = merchant.id;

    const result = await createUser({ email, name: "Test", role: "MERCHANT", merchantId, password });
    expect(result.ok).toBe(true);

    const signedIn = await auth.api.signInEmail({ body: { email, password } });
    expect(signedIn.user.email).toBe(email);
    await expect(
      auth.api.signInEmail({ body: { email, password: password + "x" } }),
    ).rejects.toThrow();

    const stored = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(stored.role).toBe("MERCHANT");
    expect(stored.merchantId).toBe(merchantId);
  });

  it("rejects the merchant role without a merchant", async () => {
    const result = await createUser({
      email: `nomerchant-${tag}@example.test`, name: "X", role: "MERCHANT", password,
    });
    expect(result.ok).toBe(false);
  });

  it("rejects a merchant on a non-merchant role", async () => {
    const result = await createUser({
      email: `extra-${tag}@example.test`, name: "X", role: "OPERATOR", merchantId, password,
    });
    expect(result.ok).toBe(false);
  });

  it("rejects a short password", async () => {
    const result = await createUser({
      email: `short-${tag}@example.test`, name: "X", role: "OPERATOR", password: "short",
    });
    expect(result.ok).toBe(false);
  });

  it("rejects a duplicate email", async () => {
    const result = await createUser({ email: email.toUpperCase(), name: "Dup", role: "OPERATOR", password });
    expect(result).toEqual({ ok: false, error: "A user with this email already exists" });
  });
});
