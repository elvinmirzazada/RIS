import { notFound, redirect } from "next/navigation";
import { ItemStatus } from "@/generated/prisma/client";
import { buildChecklist, CHECK_GROUP_LABELS, FLAW_TYPES, FLAWS_CHECK } from "@/lib/checklist";
import { getItemProgress } from "@/lib/items";
import { SHOT_TYPES } from "@/lib/photos/shots";
import { requireRole } from "@/lib/session";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DetailList, DetailRow } from "@/components/ui/detail-list";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/table";
import { BackToScan } from "./back-to-scan";
import { ActionBox, GradeBlock, PhotoThumbs, Reasons } from "./result/grade-block";

export default async function ItemPage({ params }: PageProps<"/scan/items/[id]">) {
  const user = await requireRole("OPERATOR", "MERCHANT_ADMIN", "ADMIN");
  await new Promise((r) => setTimeout(r, 2000)); // TEMP-DELAY
  const { id } = await params;

  const progress = await getItemProgress({ itemId: id, actor: user });
  if (!progress) notFound();
  const { item } = progress;
  if (item.status !== ItemStatus.SAVED) {
    redirect(progress.missingShots.length > 0 ? `/scan/items/${id}/photos` : `/scan/items/${id}/result`);
  }
  const grade = item.grade ?? progress.grade;

  const checks = item.product ? buildChecklist(item.product) : [];
  const byName = new Map(item.answers.map((a) => [a.checkName, a.result]));
  const flawsRaw = byName.get(FLAWS_CHECK);
  const flawLabels = flawsRaw
    ? flawsRaw.split(",").map((v) => FLAW_TYPES.find((f) => f.value === v)?.label ?? v).join(", ")
    : null;

  const rows = checks
    .filter((c) => byName.has(c.name))
    .map((c) => ({
      name: c.name,
      group: CHECK_GROUP_LABELS[c.group],
      question: c.label,
      answer: c.options.find((o) => o.value === byName.get(c.name))?.label ?? byName.get(c.name) ?? "",
    }));
  const known = new Set([...checks.map((c) => c.name), FLAWS_CHECK]);
  const extra = item.answers.filter((a) => !known.has(a.checkName));
  const labels = Object.fromEntries(SHOT_TYPES.map((s) => [s.value, s.label]));

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <PageHeader title="Item saved" />
      <div className="grid gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
        <GradeBlock grade={grade} />
        <ActionBox action={item.gradeAction ?? progress.action} />
      </div>
      <Reasons grade={grade} reasons={progress.reasons} />
      <Card>
        <DetailList>
          <DetailRow label="Merchant">{item.merchant.name}</DetailRow>
          <DetailRow label="Garment">
            {item.product ? (
              <>
                {item.product.title} ({item.product.sku}
                {item.product.size ? `, size ${item.product.size}` : ""}
                {item.product.colour ? `, ${item.product.colour}` : ""})
              </>
            ) : (
              "Unidentified garment"
            )}
          </DetailRow>
          <DetailRow label="Saved">{(item.savedAt ?? item.scannedAt).toLocaleString("en-GB")}</DetailRow>
          <DetailRow label="Operator">{item.operator.name}</DetailRow>
          {item.orderNumber && <DetailRow label="Order number">{item.orderNumber}</DetailRow>}
          {item.note && <DetailRow label="Note"><span className="whitespace-pre-wrap">{item.note}</span></DetailRow>}
        </DetailList>
      </Card>

      {(rows.length > 0 || flawLabels || extra.length > 0) && (
        <Table>
          <THead>
            <tr>
              <Th>Group</Th>
              <Th>Check</Th>
              <Th>Answer</Th>
            </tr>
          </THead>
          <TBody>
            {rows.map((r) => (
              <Tr key={r.name}>
                <Td className="order-1 w-full text-sm text-muted lg:w-auto lg:text-base lg:text-ink">{r.group}</Td>
                <Td className="order-2 w-full lg:w-auto">{r.question}</Td>
                <Td className="order-3 font-semibold">{r.answer}</Td>
              </Tr>
            ))}
            {flawLabels && (
              <Tr>
                <Td className="order-1 w-full text-sm text-muted lg:w-auto lg:text-base lg:text-ink">{CHECK_GROUP_LABELS.condition}</Td>
                <Td className="order-2 w-full lg:w-auto">Flaws</Td>
                <Td className="order-3 font-semibold">{flawLabels}</Td>
              </Tr>
            )}
            {extra.map((a) => (
              <Tr key={a.checkName}>
                <Td className="order-1 w-full text-sm text-muted lg:w-auto lg:text-base lg:text-ink">-</Td>
                <Td className="order-2 w-full lg:w-auto">{a.checkName}</Td>
                <Td className="order-3 font-semibold">{a.result}</Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      )}

      <PhotoThumbs photos={progress.photos} labels={labels} />
      <BackToScan />
      <ButtonLink href="/scan/saved" size="lg" className="w-full">Saved items</ButtonLink>
    </div>
  );
}
