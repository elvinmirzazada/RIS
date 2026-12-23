"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { FormFeedback } from "@/components/ui/form-feedback";
import { createUserAction, type ActionState } from "./actions";

export function CreateUserForm({
  roles,
  merchants,
  companies,
}: {
  roles: { value: string; label: string }[];
  merchants: { id: string; name: string }[];
  companies: { id: string; name: string }[] | null;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(createUserAction, null);
  const [role, setRole] = useState(roles.find((r) => r.value === "OPERATOR")?.value ?? roles[0]?.value ?? "");

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Email" htmlFor="user-email">
        <Input id="user-email" name="email" type="email" required />
      </Field>
      <Field label="Name" htmlFor="user-name">
        <Input id="user-name" name="name" required />
      </Field>
      <Field label="Role" htmlFor="user-role">
        <Select id="user-role" name="role" value={role} onChange={(e) => setRole(e.target.value)}>
          {roles.map((r) => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </Select>
      </Field>
      {role === "MERCHANT" && (
        <Field label="Merchant" htmlFor="user-merchant">
          <Select id="user-merchant" name="merchantId" required>
            <option value="">Select a merchant</option>
            {merchants.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </Select>
        </Field>
      )}
      {companies && (role === "MERCHANT_ADMIN" || role === "OPERATOR") && (
        <Field
          label={`Company${role === "OPERATOR" ? " (optional)" : ""}`}
          htmlFor="user-company"
          hint={role === "OPERATOR" ? "No company means the operator works for every merchant." : undefined}
        >
          <Select id="user-company" name="companyId" required={role === "MERCHANT_ADMIN"} aria-describedby={role === "OPERATOR" ? "user-company-hint" : undefined}>
            <option value="">{role === "OPERATOR" ? "Any company" : "Select a company"}</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="Initial password" htmlFor="user-password" hint="At least 12 characters.">
        <Input id="user-password" name="password" type="password" required minLength={12} autoComplete="new-password" aria-describedby="user-password-hint" />
      </Field>
      <FormFeedback state={state} />
      <Button type="submit" pending={pending} pendingLabel="Creating..." className="w-full">
        Create user
      </Button>
    </form>
  );
}
