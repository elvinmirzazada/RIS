"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { discardItemAction, type DiscardState } from "../actions";

export function DiscardButton({ itemId, className }: { itemId: string; className?: string }) {
  const [state, action, pending] = useActionState<DiscardState, FormData>(discardItemAction.bind(null, itemId), null);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm("Discard this item? Its answers and photos will be deleted.")) e.preventDefault();
      }}
      className="flex flex-col items-start gap-2"
    >
      <Button
        type="submit"
        variant="quiet"
        pending={pending}
        pendingLabel="Discarding..."
        className={`min-h-touch-lg text-danger-ink underline underline-offset-2 hover:bg-danger-soft ${className ?? ""}`}
      >
        Discard item
      </Button>
      {state && !state.ok && <Alert tone="danger">{state.error}</Alert>}
    </form>
  );
}
