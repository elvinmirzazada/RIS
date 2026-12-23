import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function NotFound() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-10">
      <h1 className="sr-only">Page not found</h1>
      <EmptyState title="We could not find that page." action={<ButtonLink href="/" variant="primary">Go to the start page</ButtonLink>}>
        The link may be old, or the item may have been removed.
      </EmptyState>
    </div>
  );
}
