import { AppLink } from "@/components/ui/link-progress";
import { requireRole } from "@/lib/session";
import { APP_TIME_ZONE, currentMonth } from "@/lib/time";
import { getUsage } from "@/lib/usage";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, Td, TFoot, Th, THead, Tr } from "@/components/ui/table";
import { TIER_LABELS } from "../tiers";
import { parseMonth, shiftMonth } from "./month";

const GRADES = ["A", "B", "C", "D", "X"] as const;
const num = "lg:text-right lg:tabular-nums";

export default async function UsagePage({ searchParams }: PageProps<"/admin/usage">) {
  const user = await requireRole("ADMIN", "MERCHANT_ADMIN");
  await new Promise((r) => setTimeout(r, 2000)); // TEMP-DELAY
  const month = parseMonth((await searchParams).month);
  const usage = await getUsage(month, user);
  const isCurrent = month === currentMonth();
  const { totals } = usage;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Usage"
        description={`Counts are saved items by save date in the business time zone (${APP_TIME_ZONE}); the tier is the merchant's current tier.`}
        actions={<ButtonLink href={`/admin/usage/export?month=${month}`} variant="secondary" className="max-sm:w-full">Download CSV</ButtonLink>}
      />
      <Card as="div" className="flex flex-wrap items-end gap-x-4 gap-y-3 p-4">
        <form method="get" className="flex items-end gap-2">
          <Field label="Month" htmlFor="month">
            <Input id="month" type="month" name="month" defaultValue={month} required />
          </Field>
          <Button type="submit" variant="secondary">Show</Button>
        </form>
        <div className="flex items-center gap-2">
          <ButtonLink href={`/admin/usage?month=${shiftMonth(month, -1)}`} variant="secondary">Previous month</ButtonLink>
          {!isCurrent && <ButtonLink href={`/admin/usage?month=${shiftMonth(month, 1)}`} variant="secondary">Next month</ButtonLink>}
        </div>
      </Card>
      <Table>
        <THead>
          <tr>
            <Th>Merchant</Th>
            <Th>Tier</Th>
            <Th className="lg:text-right">Total</Th>
            {GRADES.map((g) => <Th key={g} className="lg:text-right">{g}</Th>)}
            <Th className="lg:text-right">Unidentified</Th>
          </tr>
        </THead>
        <TBody>
          {usage.rows.map((r) => (
            <Tr key={r.merchantId} className={r.total === 0 ? "text-muted" : ""}>
              <Td className="order-1 min-w-0 flex-1 text-lg font-semibold lg:text-base">
                <AppLink href={`/admin/merchants/${r.merchantId}`} className="underline underline-offset-2">{r.merchantName}</AppLink>
              </Td>
              <Td className="order-2"><Badge>{TIER_LABELS[r.tier]}</Badge></Td>
              <Td label="Total" className={`order-3 w-full font-semibold lg:w-auto ${num}`}>{r.total}</Td>
              {GRADES.map((g) => <Td key={g} label={`Grade ${g}`} className={`order-4 ${num}`}>{r.byGrade[g]}</Td>)}
              <Td label="Unidentified" className={`order-5 ${num}`}>{r.unidentified}</Td>
            </Tr>
          ))}
        </TBody>
        <TFoot>
          <Tr className="max-lg:border-accent max-lg:bg-accent-soft lg:hover:bg-sunken">
            <Td className="order-1 min-w-0 flex-1 font-bold">Total</Td>
            <Td className="order-2 max-lg:hidden" />
            <Td label="Saved items" className={`order-3 w-full font-bold lg:w-auto ${num}`}>{totals.total}</Td>
            {GRADES.map((g) => <Td key={g} label={`Grade ${g}`} className={`order-4 ${num}`}>{totals.byGrade[g]}</Td>)}
            <Td label="Unidentified" className={`order-5 ${num}`}>{totals.unidentified}</Td>
          </Tr>
        </TFoot>
      </Table>
    </div>
  );
}
