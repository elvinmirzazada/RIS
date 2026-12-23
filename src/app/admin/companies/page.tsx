import { AppLink } from "@/components/ui/link-progress";
import { listCompanies } from "@/lib/companies";
import { requireRole } from "@/lib/session";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/table";
import { CreateCompanyForm } from "./create-company-form";

export default async function CompaniesPage() {
  const user = await requireRole("ADMIN");
  await new Promise((r) => setTimeout(r, 2000)); // TEMP-DELAY
  const companies = await listCompanies(user);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Companies"
        description="A company groups the merchants (branches) of one store. Its merchant admin manages them."
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        {companies.length === 0 ? (
          <EmptyState title="No companies yet." />
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Name</Th>
                <Th>Merchants</Th>
                <Th>Users</Th>
                <Th>Created</Th>
              </tr>
            </THead>
            <TBody>
              {companies.map((c) => (
                <Tr key={c.id}>
                  <Td className="order-1 w-full text-lg font-semibold lg:w-auto lg:text-base">
                    <AppLink href={`/admin/companies/${c.id}`} className="underline underline-offset-2">{c.name}</AppLink>
                  </Td>
                  <Td label="Merchants" className="order-2">{c.merchantCount}</Td>
                  <Td label="Users" className="order-3">{c.userCount}</Td>
                  <Td label="Created" className="order-4 text-muted lg:text-ink">{c.createdAt.toISOString().slice(0, 10)}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
        <Card>
          <CardTitle>Create company</CardTitle>
          <CreateCompanyForm />
        </Card>
      </div>
    </div>
  );
}
