import { streamText } from "@/lib/csv";
import { publicBaseUrl } from "@/lib/env";
import { exportMerchantItems, parseItemFilters } from "@/lib/merchant-items";
import { getSession } from "@/lib/session";
import { resolveScope } from "../scope";

function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "merchant";
}

export async function GET(request: Request) {
  const user = await getSession();
  if (!user) return new Response(null, { status: 401 });
  if (user.role !== "MERCHANT" && user.role !== "MERCHANT_ADMIN" && user.role !== "ADMIN") return new Response(null, { status: 403 });

  const url = new URL(request.url);
  const params: Record<string, string | string[]> = {};
  for (const key of new Set(url.searchParams.keys())) {
    const all = url.searchParams.getAll(key);
    params[key] = all.length > 1 ? all : all[0];
  }

  const scope = await resolveScope(user, params.merchant);
  if (scope.kind === "none") return new Response(null, { status: 403 });
  if (scope.kind === "pick") return new Response("Choose a merchant first.", { status: 400 });

  const filters = parseItemFilters(params);
  const { csv, truncated } = await exportMerchantItems({
    merchantId: scope.merchant.id,
    filters,
    baseUrl: publicBaseUrl(url.origin),
  });

  const period = filters.from || filters.to ? `${filters.from ?? "start"}-to-${filters.to ?? "now"}` : "all";
  const headers: Record<string, string> = {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="items-${slug(scope.merchant.name)}-${period}.csv"`,
    "Cache-Control": "no-store",
  };
  if (truncated) headers["X-Truncated"] = "true";
  return new Response(streamText(csv), { headers });
}
