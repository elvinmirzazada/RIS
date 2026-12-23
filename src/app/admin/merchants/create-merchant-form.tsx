"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { FormFeedback } from "@/components/ui/form-feedback";
import { createMerchant, type ActionState } from "./actions";

export function CreateMerchantForm({ companies }: { companies: { id: string; name: string }[] | null }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(createMerchant, null);

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Name" htmlFor="merchant-name">
        <Input id="merchant-name" name="name" required maxLength={120} />
      </Field>
      {companies && (
        <Field label="Company" htmlFor="merchant-company">
          <Select id="merchant-company" name="companyId" required>
            <option value="">Select a company</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="Tier" htmlFor="merchant-tier">
        <Select id="merchant-tier" name="tier" defaultValue="CHECK">
          <option value="CHECK">Check</option>
          <option value="PREPARE">Prepare</option>
          <option value="LIST_READY">List ready</option>
        </Select>
      </Field>
      <FormFeedback state={state} />
      <Button type="submit" pending={pending} pendingLabel="Creating..." className="w-full">
        Create merchant
      </Button>
    </form>
  );
}
