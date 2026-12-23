"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { saveUnidentified, type ScanActionState } from "../actions";

export function UnidentifiedForm({ defaultNote }: { defaultNote: string }) {
  const [state, action, pending] = useActionState<ScanActionState, FormData>(saveUnidentified, null);

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Note (what you can see, where it came from)" htmlFor="note">
        <Textarea
          id="note"
          name="note"
          required
          maxLength={2000}
          rows={6}
          defaultValue={defaultNote}
          className="text-lg"
          aria-invalid={state && !state.ok ? true : undefined}
          aria-describedby={state && !state.ok ? "note-error" : undefined}
        />
      </Field>
      {state && !state.ok && <Alert tone="danger"><span id="note-error">{state.error}</span></Alert>}
      <Button type="submit" size="lg" pending={pending} pendingLabel="Saving..." className="w-full">
        Save unidentified item
      </Button>
    </form>
  );
}
