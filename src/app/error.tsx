"use client";

import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function ErrorPage({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-10">
      <h1 className="sr-only">Something went wrong</h1>
      <div role="alert">
        <EmptyState
          title="Something went wrong."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => retry()}>Try again</Button>
              <ButtonLink href="/" variant="secondary">Go to the start page</ButtonLink>
            </div>
          }
        >
          Try again. If it keeps happening, tell your administrator.
        </EmptyState>
      </div>
    </div>
  );
}
