import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@/generated/prisma/client";
import { poolUrl } from "@/lib/db-url";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  const adapter = new PrismaMariaDb(poolUrl(process.env.DATABASE_URL));
  return new PrismaClient({ adapter });
}

// In development the client is kept across hot reloads. After a schema change the generated
// PrismaClient is a new class, so a kept client of the old class is replaced instead of reused.
const kept = globalForPrisma.prisma;
export const prisma = kept instanceof PrismaClient ? kept : createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
