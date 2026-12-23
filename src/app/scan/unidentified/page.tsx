import { redirect } from "next/navigation";
import { listAccessibleMerchants } from "@/lib/access";
import { getCurrentMerchantId } from "@/lib/scan/current-merchant";
import { requireRole } from "@/lib/session";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { UnidentifiedForm } from "./unidentified-form";

export default async function UnidentifiedPage({ searchParams }: PageProps<"/scan/unidentified">) {
  const user = await requireRole("OPERATOR", "MERCHANT_ADMIN", "ADMIN");
  await new Promise((r) => setTimeout(r, 2000)); // TEMP-DELAY
  const merchantId = await getCurrentMerchantId(user);
  if (!merchantId) redirect("/scan");
  const merchant = (await listAccessibleMerchants(user)).find((m) => m.id === merchantId);
  if (!merchant) redirect("/scan");

  const sp = await searchParams;
  const rawCode = Array.isArray(sp.code) ? sp.code[0] : sp.code;
  const code = (rawCode ?? "").trim().slice(0, 200);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <PageHeader
        title="Record unidentified garment"
        description={<>Merchant: <span className="font-medium text-ink">{merchant.name}</span></>}
      />
      <Card className="p-5 sm:p-6">
        <UnidentifiedForm defaultNote={code ? `Code: ${code}` : ""} />
      </Card>
      <ButtonLink href="/scan" variant="secondary" size="lg" className="w-full sm:w-fit">Back to scan</ButtonLink>
    </div>
  );
}
