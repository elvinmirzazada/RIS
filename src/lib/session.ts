import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { Role } from "@/generated/prisma/client";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  merchantId: string | null;
  companyId: string | null;
};

export function homeFor(role: Role): string {
  switch (role) {
    case Role.ADMIN:
    case Role.MERCHANT_ADMIN:
      return "/admin/merchants";
    case Role.OPERATOR:
      return "/scan";
    case Role.MERCHANT:
      return "/items";
  }
}

export async function getSession(): Promise<SessionUser | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const { id, email, name } = session.user;
  const { role, merchantId, companyId, disabled } = session.user as unknown as {
    disabled?: boolean;
    role: Role;
    merchantId?: string | null;
    companyId?: string | null;
  };
  if (disabled) return null;
  return { id, email, name, role, merchantId: merchantId ?? null, companyId: companyId ?? null };
}

export async function requireRole(...roles: Role[]): Promise<SessionUser> {
  const user = await getSession();
  if (!user) redirect("/login");
  if (!roles.includes(user.role)) redirect(homeFor(user.role));
  return user;
}
