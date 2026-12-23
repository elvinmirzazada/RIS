# Package 22: walkthroughs and go-live checklist

Read `00-conventions.md`, `docs/plan-step-5-test-and-go-live.md`, `docs/deployment.md`, `docs/runbook-backup-restore.md` and `docs/bench-test-protocol.md` first. This package writes documents and takes screenshots; it changes no application code. If you find a defect, report it.

## Audiences

Each document is for one reader. Write for that reader: plain words, short steps, no internal terms, no file names.

1. `docs/guides/operator-walkthrough.md`: for a bench worker on their first day, who has never seen the system and reads it on paper beside the tablet. Sign in, pick the merchant, scan or search, what each checklist question means with one example each, the photos to take and how to retake, what each grade means and why the system chose it, saving, the unidentified garment, resuming or discarding an item, and what to do when something goes wrong (no product found, photo will not upload, signed out). Screenshots at tablet landscape from the demo data.
2. `docs/guides/merchant-guide.md`: for a merchant's staff member who looks at results once a day on a laptop or phone. Sign in, the item list, filters, the item report and photos, export, what the grades and actions mean. A separate short section for the merchant admin: branches, catalog upload with the CSV template and its common errors, users, tier and grade actions, usage.
3. `docs/guides/platform-admin-guide.md`: for the owner. Onboarding a new company step by step, monthly usage and invoicing export, removing access for someone who left, where backups are and how to restore (link to the runbook).
4. `docs/go-live-checklist.md`: for the owner on the day. Tick boxes in order with who does each: hosting and variables, migration and admin seed, health check, backup scheduled and one restore rehearsed on staging, real bench test passed, pilot catalogs loaded, users created and passwords handed over safely, demo data absent from production, the first-day watch list, and the rollback step.

## Screenshots

Headless Chrome against the owner's dev server on port 3000 with the demo data, signed in with the demo users (password only from `DEMO_USER_PASSWORD` in the environment, never printed). Save under `docs/guides/images/`. Do not save, discard or change any item while capturing; do not stop the dev server.

## Done when

Every step in each guide was followed by you in the browser exactly as written and works. Every screenshot matches the current design. `pnpm lint` passes.

## Report

Under 300 words: the documents, steps you could not confirm, defects noticed.
