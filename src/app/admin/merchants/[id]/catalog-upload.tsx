"use client";

import { AppLink } from "@/components/ui/link-progress";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/table";
import { uploadCatalog, type UploadState } from "./catalog-actions";

export function CatalogUpload({ merchantId }: { merchantId: string }) {
  const [state, action, pending] = useActionState<UploadState, FormData>(uploadCatalog, null);

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="merchantId" value={merchantId} />
      <Field label="CSV file" htmlFor="catalog-file" hint="Maximum 4 MB.">
        <input
          id="catalog-file"
          type="file"
          name="file"
          accept=".csv,text/csv"
          required
          aria-describedby="catalog-file-hint"
          className="w-full rounded-control border border-line-strong bg-surface p-2 text-base file:mr-3 file:min-h-touch file:cursor-pointer file:rounded-control file:border file:border-line-strong file:bg-surface file:px-4 file:text-base file:font-medium hover:file:bg-sunken"
        />
      </Field>
      <p className="text-base">
        <a href="/admin/catalog-template" className="inline-flex min-h-touch items-center font-medium text-accent-ink underline underline-offset-2">Download the template</a>
      </p>
      {state && !state.ok && (
        <Alert tone="danger" className="flex flex-col gap-3">
          <p>{state.error}</p>
          {state.errors && (
            <Table className="font-normal">
              <THead>
                <tr>
                  <Th>Row</Th>
                  <Th>Column</Th>
                  <Th>Message</Th>
                </tr>
              </THead>
              <TBody>
                {state.errors.map((e, i) => (
                  <Tr key={i} className="text-ink">
                    <Td label="Row" className="order-1">{e.row > 0 ? e.row : ""}</Td>
                    <Td label="Column" className="order-2">{e.column ?? ""}</Td>
                    <Td className="order-3 w-full lg:w-auto">{e.message}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          )}
        </Alert>
      )}
      {state?.ok && (
        <Alert tone="success">
          Added {state.added}, updated {state.updated}, deactivated {state.deactivated}, total {state.total}.{" "}
          <AppLink href={`/admin/products?merchant=${merchantId}`} className="underline underline-offset-2">View products</AppLink>
        </Alert>
      )}
      <Button type="submit" pending={pending} pendingLabel="Uploading..." className="w-full sm:w-fit sm:min-w-40">
        Upload catalog
      </Button>
    </form>
  );
}
