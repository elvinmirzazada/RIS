import { assignableRoles } from "@/lib/access";
import { listCompanies } from "@/lib/companies";
import { listMerchantsFor } from "@/lib/merchants";
import { requireRole } from "@/lib/session";
import { listUsersFor } from "@/lib/users";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/table";
import { ROLE_LABELS } from "../roles";
import { CreateUserForm } from "./create-user-form";
import { UserRowActions } from "./user-row-actions";

export default async function UsersPage() {
  const user = await requireRole("ADMIN", "MERCHANT_ADMIN");
  await new Promise((r) => setTimeout(r, 2000)); // TEMP-DELAY
  const isPlatformAdmin = user.role === "ADMIN";

  const [users, merchants, companies] = await Promise.all([
    listUsersFor(user),
    listMerchantsFor(user),
    isPlatformAdmin ? listCompanies(user) : Promise.resolve(null),
  ]);
  const roles = assignableRoles(user).map((value) => ({ value, label: ROLE_LABELS[value] }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Users" />
      <div className="grid items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_22rem]">
        {users.length === 0 ? (
          <EmptyState title="No users yet." />
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Email</Th>
                <Th>Name</Th>
                <Th>Role</Th>
                <Th>Company</Th>
                <Th>Merchant</Th>
                <Th>Created</Th>
                <Th>Status</Th>
                <Th>Actions</Th>
              </tr>
            </THead>
            <TBody>
              {users.map((u) => (
                <Tr key={u.id}>
                  <Td className="order-1 w-full min-w-0 break-words text-base font-semibold lg:w-auto lg:font-normal">{u.email}</Td>
                  <Td className="order-2 text-muted lg:text-ink">{u.name}</Td>
                  <Td className="order-3"><Badge>{ROLE_LABELS[u.role]}</Badge></Td>
                  <Td label="Company" className="order-4">{u.company?.name ?? u.merchant?.company.name ?? ""}</Td>
                  <Td label="Merchant" className="order-5">{u.merchant?.name ?? ""}</Td>
                  <Td label="Created" className="order-6 text-muted lg:text-ink">{u.createdAt.toISOString().slice(0, 10)}</Td>
                  <Td className="order-3"><Badge tone={u.disabled ? "danger" : "success"}>{u.disabled ? "Disabled" : "Active"}</Badge></Td>
                  <Td className="order-7 w-full lg:w-auto">
                    {u.id === user.id ? (
                      <span className="text-sm text-muted">This is you</span>
                    ) : (
                      <UserRowActions userId={u.id} email={u.email} disabled={u.disabled} hasItems={u._count.items > 0} />
                    )}
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
        <Card>
          <CardTitle>Create user</CardTitle>
          {!isPlatformAdmin && (
            <ul className="mb-4 flex list-disc flex-col gap-1 pl-5 text-base text-muted">
              <li>Merchant admin: manages your company, its merchants, catalogs and users.</li>
              <li>Operator: scans and checks returned items for your merchants.</li>
              <li>Merchant viewer: sees the saved items of one merchant and downloads the export.</li>
            </ul>
          )}
          <CreateUserForm
            roles={roles}
            merchants={merchants.map((m) => ({ id: m.id, name: isPlatformAdmin ? `${m.name} (${m.companyName})` : m.name }))}
            companies={companies}
          />
        </Card>
      </div>
    </div>
  );
}
