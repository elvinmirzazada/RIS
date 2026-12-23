import "dotenv/config";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../src/generated/prisma/client";
import { poolUrl } from "../src/lib/db-url";
import { DEFAULT_GRADE_ACTIONS } from "../src/lib/grades";

const prisma = new PrismaClient({
  adapter: new PrismaMariaDb(poolUrl(process.env.DATABASE_URL)),
});

async function seedMerchant() {
  if (await prisma.merchant.findFirst({ where: { name: "Demo Merchant" } })) return;
  const company = await prisma.company.upsert({
    where: { name: "Demo Company" },
    update: {},
    create: { name: "Demo Company" },
  });
  await prisma.merchant.create({
    data: {
      name: "Demo Merchant",
      companyId: company.id,
      tier: "CHECK",
      gradeActions: DEFAULT_GRADE_ACTIONS,
    },
  });
}

async function seedAdmin() {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error("SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set in .env");
  }
  if (await prisma.user.findUnique({ where: { email } })) return;

  const { createUser } = await import("../src/lib/users");
  const result = await createUser({ email, name: "Admin", role: "ADMIN", password });
  if (!result.ok) throw new Error(`Could not create the admin user: ${result.error}`);
}

async function main() {
  if (process.env.SEED_DEMO_MERCHANT === "true") await seedMerchant();
  await seedAdmin();
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    const { prisma: appPrisma } = await import("../src/lib/db");
    await appPrisma.$disconnect();
  });
