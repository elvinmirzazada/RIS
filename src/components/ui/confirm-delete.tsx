"use client";

import { useActionState, useState } from "react";
import { Button } from "./button";
import { FormFeedback } from "./form-feedback";

type State = { ok: true; message: string } | { ok: false; error: string } | null;

/** A delete button that asks first. The question names what will be deleted; the form posts `fields`. */
export function ConfirmDelete({
  action,
  fields,
  label,
  question,
}: {
  action: (prev: State, formData: FormData) => Promise<State>;
  fields: Record<string, string>;
  label: string;
  question: string;
}) {
  const [state, formAction, pending] = useActionState<State, FormData>(action, null);
  const [asking, setAsking] = useState(false);

  return (
    <div className="flex flex-col items-start gap-3">
      {!asking ? (
        <Button variant="secondary" onClick={() => setAsking(true)}>{label}</Button>
      ) : (
        <form action={formAction} className="flex flex-col items-start gap-3" role="group" aria-label="Confirm delete">
          {Object.entries(fields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <p className="text-base font-medium">{question}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="destructive" pending={pending} pendingLabel="Deleting...">Yes, delete</Button>
            <Button variant="quiet" onClick={() => setAsking(false)} disabled={pending}>Cancel</Button>
          </div>
        </form>
      )}
      <FormFeedback state={state} />
    </div>
  );
}
