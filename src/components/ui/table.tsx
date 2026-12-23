import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

/*
 * Table that becomes a list of cards below md. Each Tr is a card on a phone; give cells
 * their phone position with `order-*` and widths. A Td with `label` shows that label
 * before its value on a phone and is hidden when empty. Header row is visually hidden
 * on a phone but stays for screen readers.
 */
export function Table({ className, ...rest }: ComponentProps<"table">) {
  return (
    <div className="lg:overflow-hidden lg:rounded-card lg:border lg:border-line lg:bg-surface lg:shadow-card">
      <table className={cn("block w-full text-left text-base lg:table", className)} {...rest} />
    </div>
  );
}

export function THead({ className, ...rest }: ComponentProps<"thead">) {
  return <thead className={cn("sr-only lg:not-sr-only lg:table-header-group", className)} {...rest} />;
}

export function TBody({ className, ...rest }: ComponentProps<"tbody">) {
  return <tbody className={cn("flex flex-col gap-3 lg:table-row-group", className)} {...rest} />;
}

export function Tr({ className, ...rest }: ComponentProps<"tr">) {
  return (
    <tr
      className={cn(
        "flex flex-wrap items-start gap-x-3 gap-y-1 rounded-card border border-line bg-surface p-4 shadow-card",
        "lg:table-row lg:rounded-none lg:border-0 lg:border-b lg:p-0 lg:shadow-none lg:last:border-b-0 lg:hover:bg-page",
        className,
      )}
      {...rest}
    />
  );
}

export function Th({ className, ...rest }: ComponentProps<"th">) {
  return <th scope="col" className={cn("border-b border-line bg-surface px-3 py-3 text-sm font-medium text-muted lg:table-cell", className)} {...rest} />;
}

export function Td({ label, children, className, ...rest }: Omit<ComponentProps<"td">, "label"> & { label?: string; children?: ReactNode }) {
  const empty = children === null || children === undefined || children === "";
  return (
    <td
      className={cn("block lg:table-cell lg:px-3 lg:py-3 lg:align-middle", empty && "max-lg:hidden", className)}
      {...rest}
    >
      {label && <span className="text-muted lg:hidden">{label}: </span>}
      {children}
    </td>
  );
}

/** Totals row group. On a phone it is one more card below the list. */
export function TFoot({ className, ...rest }: ComponentProps<"tfoot">) {
  return <tfoot className={cn("mt-3 flex flex-col lg:mt-0 lg:table-footer-group lg:border-t lg:border-line-strong lg:bg-sunken lg:font-bold", className)} {...rest} />;
}
