"use client";

import { useActionState } from "react";
import { GRADES, type GradeActions } from "@/lib/grades";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { FormFeedback } from "@/components/ui/form-feedback";
import { GradeBadge } from "@/components/ui/grade";
import { updateMerchant, type ActionState } from "../actions";

export function EditMerchantForm({
  merchant,
}: {
  merchant: { id: string; name: string; tier: string; gradeActions: GradeActions };
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(updateMerchant, null);

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="id" value={merchant.id} />
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Name" htmlFor="edit-name">
          <Input id="edit-name" name="name" required maxLength={120} defaultValue={merchant.name} />
        </Field>
        <Field label="Tier" htmlFor="edit-tier">
          <Select id="edit-tier" name="tier" defaultValue={merchant.tier}>
            <option value="CHECK">Check</option>
            <option value="PREPARE">Prepare</option>
            <option value="LIST_READY">List ready</option>
          </Select>
        </Field>
      </div>
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-1 text-lg font-semibold">What the merchant does with each grade</legend>
        {GRADES.map((g) => (
          <div key={g} className="flex items-start gap-3">
            <GradeBadge grade={g} className="mt-9 hidden shrink-0 sm:inline-flex" />
            <Field label={`Action for grade ${g}`} htmlFor={`edit-action-${g}`} className="min-w-0 flex-1">
              <Input id={`edit-action-${g}`} name={`action_${g}`} required maxLength={200} defaultValue={merchant.gradeActions[g]} />
            </Field>
          </div>
        ))}
      </fieldset>
      <FormFeedback state={state} />
      <Button type="submit" pending={pending} pendingLabel="Saving..." className="w-full sm:w-fit sm:min-w-40">
        Save
      </Button>
    </form>
  );
}
