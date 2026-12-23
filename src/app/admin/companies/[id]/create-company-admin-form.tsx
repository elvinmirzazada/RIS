"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { FormFeedback } from "@/components/ui/form-feedback";
import { createCompanyAdminAction, type ActionState } from "../actions";

export function CreateCompanyAdminForm({ companyId }: { companyId: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(createCompanyAdminAction, null);

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="companyId" value={companyId} />
      <Field label="Email" htmlFor="ca-email">
        <Input id="ca-email" name="email" type="email" required />
      </Field>
      <Field label="Name" htmlFor="ca-name">
        <Input id="ca-name" name="name" required />
      </Field>
      <Field label="Initial password" htmlFor="ca-password" hint="At least 12 characters.">
        <Input id="ca-password" name="password" type="password" required minLength={12} autoComplete="new-password" aria-describedby="ca-password-hint" />
      </Field>
      <FormFeedback state={state} />
      <Button type="submit" pending={pending} pendingLabel="Creating..." className="w-full">
        Create merchant admin
      </Button>
    </form>
  );
}
