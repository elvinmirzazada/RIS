import { getSession } from "@/lib/session";
import { getUsage, usageToCsv } from "@/lib/usage";
import { parseMonth } from "../month";

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) return new Response(null, { status: 401 });
  if (session.role !== "ADMIN" && session.role !== "MERCHANT_ADMIN") return new Response(null, { status: 403 });

  const month = parseMonth(new URL(request.url).searchParams.get("month") ?? undefined);
  const csv = usageToCsv(await getUsage(month, session));
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="usage-${month}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
