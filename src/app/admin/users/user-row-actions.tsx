"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { FormFeedback } from "@/components/ui/form-feedback";
import {
  deleteUserAction,
  resetUserPasswordAction,
  setUserDisabledAction,
  type ActionState,
} from "./actions";

type Mode = "reset" | "delete" | null;

export function UserRowActions({
  userId,
  email,
  disabled,
  hasItems,
}: {
  userId: string;
  email: string;
  disabled: boolean;
  hasItems: boolean;
}) {
  const [mode, setMode] = useState<Mode>(null);
  const [last, setLast] = useState<ActionState>(null);
  const run = (act: (prev: ActionState, fd: FormData) => Promise<ActionState>, closes = false) =>
    async (prev: ActionState, fd: FormData) => {
      const result = await act(prev, fd);
      setLast(result);
      if (result?.ok && closes) setMode(null);
      return result;
    };
  const [, toggle, toggling] = useActionState<ActionState, FormData>(run(setUserDisabledAction), null);
  const [, reset, resetting] = useActionState<ActionState, FormData>(run(resetUserPasswordAction, true), null);
  const [, remove, deleting] = useActionState<ActionState, FormData>(run(deleteUserAction), null);

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap gap-2">
        <form action={toggle}>
          <input type="hidden" name="userId" value={userId} />
          <input type="hidden" name="disabled" value={disabled ? "false" : "true"} />
          <Button type="submit" variant="secondary" pending={toggling} pendingLabel={disabled ? "Enabling..." : "Disabling..."} aria-label={`${disabled ? "Enable" : "Disable"} ${email}`}>
            {disabled ? "Enable" : "Disable"}
          </Button>
        </form>
        <Button variant="secondary" onClick={() => setMode(mode === "reset" ? null : "reset")} aria-expanded={mode === "reset"} aria-label={`Reset password of ${email}`}>
          Reset password
        </Button>
        {hasItems ? (
          <span className="self-center text-sm text-muted">Has items: disable instead of deleting.</span>
        ) : (
          <Button variant="secondary" onClick={() => setMode(mode === "delete" ? null : "delete")} aria-expanded={mode === "delete"} aria-label={`Delete ${email}`}>
            Delete
          </Button>
        )}
      </div>
      {mode === "reset" && (
        <form action={reset} className="flex w-full max-w-sm flex-col gap-3 rounded-control border border-line p-3">
          <input type="hidden" name="userId" value={userId} />
          <Field label="New password" htmlFor={`pw-${userId}`} hint="At least 12 characters. The user is signed out everywhere.">
            <Input id={`pw-${userId}`} name="password" type="password" required minLength={12} autoComplete="new-password" />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" pending={resetting} pendingLabel="Saving...">Set password</Button>
            <Button variant="quiet" onClick={() => setMode(null)}>Cancel</Button>
          </div>
        </form>
      )}
      {mode === "delete" && (
        <form action={remove} role="group" aria-label={`Confirm delete of ${email}`} className="flex w-full max-w-sm flex-col gap-3 rounded-control border border-danger/40 p-3">
          <input type="hidden" name="userId" value={userId} />
          <p className="text-base font-medium">Delete {email}? This cannot be undone.</p>
          <div className="flex gap-2">
            <Button type="submit" variant="destructive" pending={deleting} pendingLabel="Deleting...">Yes, delete</Button>
            <Button variant="quiet" onClick={() => setMode(null)}>Cancel</Button>
          </div>
        </form>
      )}
      <FormFeedback state={last} />
    </div>
  );
}
