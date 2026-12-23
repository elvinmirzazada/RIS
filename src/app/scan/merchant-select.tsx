"use client";

import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Field, Select } from "@/components/ui/field";
import { setCurrentMerchant } from "./actions";

export function MerchantSelect({
  merchants,
  currentId,
}: {
  merchants: { id: string; name: string; companyName: string }[];
  currentId: string | null;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const manyCompanies = new Set(merchants.map((m) => m.companyName)).size > 1;

  return (
    <div className="flex flex-col gap-2">
      <Field label="Merchant" htmlFor="current-merchant">
        <Select
          id="current-merchant"
          size="lg"
          value={currentId ?? ""}
          disabled={pending}
          onChange={(e) => {
            const id = e.target.value;
            if (!id) return;
            startTransition(async () => {
              const r = await setCurrentMerchant(id);
              setError(r.ok ? null : r.error);
            });
          }}
        >
          {currentId === null && <option value="">Choose a merchant...</option>}
          {merchants.map((m) => (
            <option key={m.id} value={m.id}>{manyCompanies ? `${m.name} (${m.companyName})` : m.name}</option>
          ))}
        </Select>
      </Field>
      {error && <Alert tone="danger">{error}</Alert>}
    </div>
  );
}
