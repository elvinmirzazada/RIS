import { notFound } from "next/navigation";
import { AppLink } from "@/components/ui/link-progress";
import { getCompany } from "@/lib/companies";
import { requireRole } from "@/lib/session";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionHeading } from "@/components/ui/section-heading";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/table";
import { ROLE_LABELS } from "../../roles";
import { TIER_LABELS } from "../../tiers";
import { deleteCompanyAction } from "../actions";
import { CreateCompanyAdminForm } from "./create-company-admin-form";

export default async function CompanyPage({ params }: PageProps<"/admin/companies/[id]">) {
  const user = await requireRole("ADMIN");
  await new Promise((r) => setTimeout(r, 2000)); // TEMP-DELAY
  const { id } = await params;

  const company = await getCompany(user, id);
  if (!company) notFound();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={company.name}
        actions={<ButtonLink href="/admin/companies" variant="secondary">All companies</ButtonLink>}
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-6">
          <section>
            <SectionHeading>Merchants</SectionHeading>
            {company.merchants.length === 0 ? (
              <EmptyState title="No merchants yet.">The merchant admin creates them.</EmptyState>
            ) : (
              <ul className="flex flex-col gap-2">
                {company.merchants.map((m) => (
                  <li key={m.id}>
                    <AppLink
                      href={`/admin/merchants/${m.id}`}
                      className="flex min-h-touch items-center justify-between gap-3 rounded-card border border-line bg-surface px-4 py-2 shadow-card hover:bg-sunken"
                    >
                      <span className="font-medium">{m.name}</span>
                      <Badge>{TIER_LABELS[m.tier]}</Badge>
                    </AppLink>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <SectionHeading>Users</SectionHeading>
            <Table>
              <THead>
                <tr>
                  <Th>Email</Th>
                  <Th>Name</Th>
                  <Th>Role</Th>
                  <Th>Merchant</Th>
                </tr>
              </THead>
              <TBody>
                {company.users.map((u) => (
                  <Tr key={u.id}>
                    <Td className="order-1 w-full min-w-0 break-words font-semibold lg:w-auto lg:font-normal">{u.email}</Td>
                    <Td className="order-2 text-muted lg:text-ink">{u.name}</Td>
                    <Td className="order-3"><Badge>{ROLE_LABELS[u.role]}</Badge></Td>
                    <Td label="Merchant" className="order-4">{u.merchantName}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </section>
        </div>
        <div className="flex flex-col gap-6">
          <Card>
            <CardTitle>Create merchant admin</CardTitle>
            <CreateCompanyAdminForm companyId={company.id} />
          </Card>
          <Card>
            <CardTitle>Delete company</CardTitle>
            {company.merchants.length > 0 || company.users.length > 0 ? (
              <p className="text-base text-muted">
                This company still has {company.merchants.length} merchant{company.merchants.length === 1 ? "" : "s"} and {company.users.length} user{company.users.length === 1 ? "" : "s"}. A company can be deleted when it has neither.
              </p>
            ) : (
              <ConfirmDelete
                action={deleteCompanyAction}
                fields={{ id: company.id }}
                label="Delete company"
                question={`Delete the company ${company.name}? It has no merchants and no users. This cannot be undone.`}
              />
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
