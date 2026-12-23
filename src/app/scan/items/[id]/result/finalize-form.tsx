"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { finalizeItemAction, type FinalizeState } from "../actions";

export function FinalizeForm({ itemId }: { itemId: string }) {
  const [state, action, pending] = useActionState<FinalizeState, FormData>(finalizeItemAction.bind(null, itemId), null);
  return (
    <form action={action} className="flex flex-col gap-2">
      {state && !state.ok && (
        <Alert tone="danger">
          {state.error}
          {state.missingShots && state.missingShots.length > 0 && (
            <>
              {" "}
              <Link href={`/scan/items/${itemId}/photos`} className="underline underline-offset-2">Go to photos</Link>
            </>
          )}
        </Alert>
      )}
      <Button type="submit" size="lg" pending={pending} pendingLabel="Saving..." className="w-full">
        Save and scan next
      </Button>
    </form>
  );
}
