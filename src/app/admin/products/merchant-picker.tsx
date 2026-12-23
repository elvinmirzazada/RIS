"use client";

import { useRef } from "react";
import { Field, Select } from "@/components/ui/field";

/** Choose which merchant's catalog to show. Submits as a plain GET form, so the choice lives in the URL (?merchant=). */
export function MerchantPicker({
  merchants,
  currentId,
}: {
  merchants: { id: string; name: string; companyName: string }[];
  currentId: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const manyCompanies = new Set(merchants.map((m) => m.companyName)).size > 1;
  return (
    <form ref={formRef} method="get" className="max-w-xl">
      <Field label="Merchant" htmlFor="merchant">
        <Select id="merchant" name="merchant" defaultValue={currentId} onChange={() => formRef.current?.requestSubmit()}>
          {merchants.map((m) => (
            <option key={m.id} value={m.id}>{manyCompanies ? `${m.name} (${m.companyName})` : m.name}</option>
          ))}
        </Select>
      </Field>
      <noscript>
        <button type="submit" className="mt-2 min-h-touch rounded-control border border-line-strong px-4">Show products</button>
      </noscript>
    </form>
  );
}
