import { notFound } from "next/navigation";
import { DEFAULT_GRADE_ACTIONS, gradeActionsSchema } from "@/lib/grades";
import { getMerchantFor, getMerchantRemoval } from "@/lib/merchants";
import { requireRole } from "@/lib/session";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { Card, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { deleteMerchant } from "../actions";
import { TIER_LABELS } from "../../tiers";
import { CatalogUpload } from "./catalog-upload";
import { EditMerchantForm } from "./edit-merchant-form";

export default async function MerchantPage({ params }: PageProps<"/admin/merchants/[id]">) {
  const user = await requireRole("ADMIN", "MERCHANT_ADMIN");
  await new Promise((r) => setTimeout(r, 2000)); // TEMP-DELAY
  const { id } = await params;

  const merchant = await getMerchantFor(user, id);
  if (!merchant) notFound();

  const removal = await getMerchantRemoval(user, id);

  const parsed = gradeActionsSchema.safeParse(merchant.gradeActions);
  const gradeActions = parsed.success ? parsed.data : DEFAULT_GRADE_ACTIONS;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={merchant.name}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Badge>{TIER_LABELS[merchant.tier]}</Badge>
            {user.role === "ADMIN" && <span>Company: {merchant.company.name}</span>}
          </span>
        }
        actions={<ButtonLink href={`/admin/products?merchant=${merchant.id}`} variant="secondary">Products</ButtonLink>}
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card>
          <CardTitle>Settings</CardTitle>
          <EditMerchantForm
            merchant={{ id: merchant.id, name: merchant.name, tier: merchant.tier, gradeActions }}
          />
        </Card>
        <Card>
          <CardTitle>Catalog upload</CardTitle>
          <CatalogUpload merchantId={merchant.id} />
        </Card>
        {removal && (
          <Card>
            <CardTitle>Delete merchant</CardTitle>
            {removal.items > 0 ? (
              <p className="text-base text-muted">
                This merchant has {removal.items} saved or started item{removal.items === 1 ? "" : "s"}, so it cannot be deleted. Items are kept for the reports.
              </p>
            ) : removal.users > 0 ? (
              <p className="text-base text-muted">
                This merchant still has {removal.users} user{removal.users === 1 ? "" : "s"}. Delete or move them first, then delete the merchant.
              </p>
            ) : (
              <ConfirmDelete
                action={deleteMerchant}
                fields={{ id: merchant.id }}
                label="Delete merchant"
                question={`Delete the merchant ${merchant.name} and its ${removal.products} product${removal.products === 1 ? "" : "s"}? This cannot be undone.`}
              />
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
