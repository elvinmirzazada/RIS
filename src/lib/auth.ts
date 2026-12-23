import { APIError, betterAuth } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "@/lib/db";
import { getEnv } from "@/lib/env";

const env = getEnv();

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "mysql" }),
  // Extra origins allowed to sign in besides BETTER_AUTH_URL (AUTH_TRUSTED_ORIGINS). Used by `pnpm dev:lan`.
  trustedOrigins: env.AUTH_TRUSTED_ORIGINS,
  // Counters live in the database so the limit holds across instances. Better Auth enables it in production only.
  rateLimit: {
    storage: "database",
    window: 60,
    max: 100,
    customRules: { "/sign-in/email": { window: 60, max: 5 } },
  },
  advanced: {
    useSecureCookies: env.production,
    ipAddress: env.AUTH_TRUSTED_PROXIES.length > 0 ? { trustedProxies: env.AUTH_TRUSTED_PROXIES } : undefined,
  },
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 12,
  },
  user: {
    additionalFields: {
      role: { type: "string", required: false, defaultValue: "OPERATOR", input: false },
      merchantId: { type: "string", required: false, input: false },
      companyId: { type: "string", required: false, input: false },
      disabled: { type: "boolean", required: false, defaultValue: false, input: false },
    },
  },
  hooks: {
    // A disabled user gets the same answer as a wrong password.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-in/email") return;
      const email = typeof ctx.body?.email === "string" ? ctx.body.email.trim().toLowerCase() : "";
      if (!email) return;
      const user = await prisma.user.findUnique({ where: { email }, select: { disabled: true } });
      if (user?.disabled) throw new APIError("UNAUTHORIZED", { message: "Invalid email or password" });
    }),
  },
  databaseHooks: {
    // Backstop for any other way a session could be created.
    session: {
      create: {
        before: async (session) => {
          const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { disabled: true } });
          return user?.disabled ? false : undefined;
        },
      },
    },
  },
  plugins: [nextCookies()],
});
