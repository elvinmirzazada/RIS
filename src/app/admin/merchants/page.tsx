import { AppLink } from "@/components/ui/link-progress";
import { listCompanies } from "@/lib/companies";
import { listMerchantsFor } from "@/lib/merchants";
import { requireRole } from "@/lib/session";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/table";
import { TIER_LABELS } from "../tiers";
import { CreateMerchantForm } from "./create-merchant-form";

export default async function MerchantsPage() {
  const user = await requireRole("ADMIN", "MERCHANT_ADMIN");
  await new Promise((r) => setTimeout(r, 2000)); // TEMP-DELAY
  const isPlatformAdmin = user.role === "ADMIN";

  const [merchants, companies] = await Promise.all([
    listMerchantsFor(user),
    isPlatformAdmin ? listCompanies(user) : Promise.resolve(null),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Merchants"
        description={`A merchant is one branch. ${isPlatformAdmin ? "Each merchant belongs to a company." : "All merchants here belong to your company."}`}
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        {merchants.length === 0 ? (
          <EmptyState title="No merchants yet." />
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Name</Th>
                {isPlatformAdmin && <Th>Company</Th>}
                <Th>Tier</Th>
                <Th>Active products</Th>
                <Th>Users</Th>
                <Th>Created</Th>
              </tr>
            </THead>
            <TBody>
              {merchants.map((m) => (
                <Tr key={m.id}>
                  <Td className="order-1 min-w-0 flex-1 text-lg font-semibold lg:text-base">
                    <AppLink href={`/admin/merchants/${m.id}`} className="underline underline-offset-2">{m.name}</AppLink>
                  </Td>
                  {isPlatformAdmin && <Td label="Company" className="order-3 w-full lg:w-auto">{m.companyName}</Td>}
                  <Td className="order-2"><Badge>{TIER_LABELS[m.tier]}</Badge></Td>
                  <Td label="Active products" className="order-4">{m.activeProducts}</Td>
                  <Td label="Users" className="order-5">{m.userCount}</Td>
                  <Td label="Created" className="order-6 text-muted lg:text-ink">{m.createdAt.toISOString().slice(0, 10)}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
        <Card>
          <CardTitle>Create merchant</CardTitle>
          <CreateMerchantForm companies={companies} />
        </Card>
      </div>
    </div>
  );
}
