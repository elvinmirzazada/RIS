import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Prisma, Role } from "@/generated/prisma/client";
import { type Actor, assignableRoles, canManageMerchant, findManageableUser, userScope } from "@/lib/access";

export const createUserSchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address")),
    name: z.string().trim().min(1, "Name is required"),
    role: z.enum(Role),
    merchantId: z.string().trim().min(1).nullish(),
    companyId: z.string().trim().min(1).nullish(),
    password: z.string().min(12, "Password must be at least 12 characters"),
  })
  .superRefine((value, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    const hasMerchant = Boolean(value.merchantId);
    const hasCompany = Boolean(value.companyId);
    if (value.role === Role.MERCHANT) {
      if (!hasMerchant) issue("merchantId", "A merchant user needs a merchant");
      if (hasCompany) issue("companyId", "A merchant user belongs to a merchant, not a company");
    } else if (hasMerchant) {
      issue("merchantId", "Only merchant users can have a merchant");
    }
    if (value.role === Role.MERCHANT_ADMIN && !hasCompany) {
      issue("companyId", "A merchant admin needs a company");
    }
    if ((value.role === Role.ADMIN) && hasCompany) {
      issue("companyId", "A platform admin cannot have a company");
    }
  });

export type CreateUserInput = z.input<typeof createUserSchema>;

export type CreateUserResult =
  | { ok: true; userId: string }
  | { ok: false; error: string };

export async function createUser(input: CreateUserInput): Promise<CreateUserResult> {
  const parsed = createUserSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }
  const { email, name, role, password } = parsed.data;
  const merchantId = parsed.data.merchantId ?? null;
  const companyId = parsed.data.companyId ?? null;

  if (await prisma.user.findUnique({ where: { email } })) {
    return { ok: false, error: EMAIL_TAKEN };
  }
  if (merchantId && !(await prisma.merchant.findUnique({ where: { id: merchantId } }))) {
    return { ok: false, error: "Merchant not found" };
  }
  if (companyId && !(await prisma.company.findUnique({ where: { id: companyId } }))) {
    return { ok: false, error: "Company not found" };
  }

  const ctx = await auth.$context;
  const hash = await ctx.password.hash(password);
  const user = await ctx.internalAdapter.createUser({
    email,
    name,
    emailVerified: false,
    role,
    merchantId,
    companyId,
  }, { method: "admin" });
  try {
    await ctx.internalAdapter.linkAccount({
      userId: user.id,
      providerId: "credential",
      accountId: user.id,
      password: hash,
    });
  } catch (error) {
    await prisma.user.delete({ where: { id: user.id } });
    throw error;
  }
  return { ok: true, userId: user.id };
}

export const EMAIL_TAKEN = "A user with this email already exists";
// What anyone but a platform admin is told: it still shows that the address is registered (emails are unique
// across all companies, so that cannot be hidden), but it does not say whose it is or that an account exists.
export const EMAIL_UNAVAILABLE = "This email address cannot be used";

export async function createUserAs(actor: Actor, input: CreateUserInput): Promise<CreateUserResult> {
  const role = z.enum(Role).safeParse(input.role);
  if (!role.success) return { ok: false, error: "Choose a role" };
  if (!assignableRoles(actor).includes(role.data)) {
    return { ok: false, error: "You cannot create a user with this role" };
  }

  if (actor.role === Role.ADMIN) return createUser(input);

  if (!actor.companyId) return { ok: false, error: "Your account has no company" };
  let result: CreateUserResult;
  if (role.data === Role.MERCHANT) {
    const merchantId = typeof input.merchantId === "string" ? input.merchantId.trim() : "";
    if (!(await canManageMerchant(actor, merchantId))) return { ok: false, error: "Merchant not found" };
    result = await createUser({ ...input, merchantId, companyId: null });
  } else {
    result = await createUser({ ...input, merchantId: null, companyId: actor.companyId });
  }
  return !result.ok && result.error === EMAIL_TAKEN ? { ok: false, error: EMAIL_UNAVAILABLE } : result;
}

export async function listUsersFor(actor: Actor) {
  return prisma.user.findMany({
    where: userScope(actor),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
      disabled: true,
      merchantId: true,
      companyId: true,
      merchant: { select: { name: true, company: { select: { name: true } } } },
      company: { select: { name: true } },
      _count: { select: { items: true } },
    },
  });
}

export type UserActionResult = { ok: true } | { ok: false; error: string };

export const USER_NOT_FOUND = "User not found";
const LOCKED_TRANSACTION = { isolationLevel: "ReadCommitted" } as const;
const passwordSchema = z.string().min(12, "Password must be at least 12 characters");

// Takes the lock on every enabled platform admin, then reports whether another one remains besides userId.
export async function anotherEnabledAdmin(tx: Prisma.TransactionClient, userId: string): Promise<boolean> {
  await tx.$queryRaw`SELECT id FROM User WHERE role = 'ADMIN' AND disabled = false FOR UPDATE`;
  return (await tx.user.count({ where: { role: Role.ADMIN, disabled: false, id: { not: userId } } })) > 0;
}

// Disables or enables a user. Disabling ends every session of the user at once; their items stay.
// Refused: a user outside the actor's reach (not found), oneself, the last enabled platform admin.
export async function setUserDisabledAs(actor: Actor, userId: string, disabled: boolean): Promise<UserActionResult> {
  const target = await findManageableUser(actor, userId);
  if (!target) return { ok: false, error: USER_NOT_FOUND };
  if (disabled) {
    if (target.id === actor.id) return { ok: false, error: "You cannot disable your own account" };
    const refused = await prisma.$transaction(async (tx) => {
      if (target.role === Role.ADMIN && !target.disabled && !(await anotherEnabledAdmin(tx, target.id))) return true;
      await tx.user.update({ where: { id: target.id }, data: { disabled: true } });
      return false;
    }, LOCKED_TRANSACTION);
    if (refused) return { ok: false, error: "The last enabled platform admin cannot be disabled" };
    await (await auth.$context).internalAdapter.deleteUserSessions(target.id);
  } else {
    await prisma.user.update({ where: { id: target.id }, data: { disabled: false } });
  }
  return { ok: true };
}

// Sets a new password and ends every session of the user. The password is not stored or returned anywhere else.
export async function resetUserPasswordAs(actor: Actor, userId: string, password: string): Promise<UserActionResult> {
  const parsed = passwordSchema.safeParse(password);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const target = await findManageableUser(actor, userId);
  if (!target) return { ok: false, error: USER_NOT_FOUND };
  if (!(await prisma.account.findFirst({ where: { userId: target.id, providerId: "credential" }, select: { id: true } }))) {
    return { ok: false, error: "This user has no password sign-in" };
  }
  const ctx = await auth.$context;
  await ctx.internalAdapter.updatePassword(target.id, await ctx.password.hash(parsed.data));
  await ctx.internalAdapter.deleteUserSessions(target.id);
  return { ok: true };
}

export const USER_HAS_ITEMS = "This user has saved or started items. Disable the user instead.";

// Deletes a user who has no items (saved or started). Refused: outside the actor's reach (not found), oneself,
// the last enabled platform admin, a user with items.
export async function deleteUserAs(actor: Actor, userId: string): Promise<UserActionResult> {
  const target = await findManageableUser(actor, userId);
  if (!target) return { ok: false, error: USER_NOT_FOUND };
  if (target.id === actor.id) return { ok: false, error: "You cannot delete your own account" };
  try {
    return await prisma.$transaction(async (tx): Promise<UserActionResult> => {
      // Saving an item takes this same lock first, so no item can appear between the count and the delete.
      await tx.$queryRaw`SELECT id FROM User WHERE id = ${target.id} FOR UPDATE`;
      if (target.role === Role.ADMIN && !target.disabled && !(await anotherEnabledAdmin(tx, target.id))) {
        return { ok: false, error: "The last enabled platform admin cannot be deleted" };
      }
      if ((await tx.item.count({ where: { operatorId: target.id } })) > 0) return { ok: false, error: USER_HAS_ITEMS };
      await tx.user.delete({ where: { id: target.id } });
      return { ok: true };
    }, LOCKED_TRANSACTION);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && (e.code === "P2003" || e.code === "P2014")) {
      return { ok: false, error: USER_HAS_ITEMS };
    }
    throw e;
  }
}
