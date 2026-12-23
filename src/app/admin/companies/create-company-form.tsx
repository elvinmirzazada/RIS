"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { FormFeedback } from "@/components/ui/form-feedback";
import { createCompanyAction, type ActionState } from "./actions";

export function CreateCompanyForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(createCompanyAction, null);

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Name" htmlFor="company-name">
        <Input id="company-name" name="name" required maxLength={120} />
      </Field>
      <FormFeedback state={state} />
      <Button type="submit" pending={pending} pendingLabel="Creating..." className="w-full">
        Create company
      </Button>
    </form>
  );
}
