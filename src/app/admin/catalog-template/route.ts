import { readFile } from "node:fs/promises";
import path from "node:path";
import { requireRole } from "@/lib/session";

export async function GET() {
  await requireRole("ADMIN", "MERCHANT_ADMIN");
  const body = await readFile(path.join(process.cwd(), "samples", "catalog-example.csv"));
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="catalog-example.csv"',
    },
  });
}
