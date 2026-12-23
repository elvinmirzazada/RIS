# RIS: returns inspection system

Next.js app (TypeScript, App Router, Tailwind) with MySQL 8 in Docker, Prisma and Better Auth.

## Prerequisites

- Node 24 and pnpm
- Docker with the `docker-compose` command

## Start from a fresh clone

```bash
pnpm install                 # also generates the Prisma client into src/generated/prisma
cp .env.example .env         # then fill in every value (local suggestions are in the comments); DATABASE_URL must match the MYSQL_* values, for example mysql://ris:PASSWORD@localhost:3307/ris and BETTER_AUTH_URL=http://localhost:3000
pnpm db:up                   # starts MySQL (project "ris", container "ris-mysql", host port 3307) and waits until healthy
pnpm db:migrate              # applies migrations
pnpm db:seed                 # creates the admin from SEED_ADMIN_*; with SEED_DEMO_MERCHANT=true also an empty "Demo Merchant"
pnpm dev                     # http://localhost:3000
```

Other scripts: `pnpm test`, `pnpm test:clean`, `pnpm lint`, `pnpm build`, `pnpm db:studio`, `pnpm db:demo` (see "Demo data").

The database tests tag every row they create with `ztest` plus eight hex digits and delete it afterwards. If a run is killed and leaves rows behind, `pnpm test:clean` deletes exactly the rows carrying that tag (`pnpm test:clean --dry-run` only counts; `pnpm test:clean T17` also clears the rows of a manual check whose names start with `T17` and whose emails start with `t17-`).

## Loading a catalog

Sign in as the admin, open a merchant under Merchants, and upload a CSV in the "Catalog upload" section (template download link included; the same file is in `samples/catalog-example.csv`). Maximum 4 MB, UTF-8. The result shows rows added, updated and deactivated, or a list of errors with row numbers. The import is all or nothing: if any row has an error nothing is saved. Uploading again updates products by SKU and marks products missing from the file as inactive; products are never deleted. Browse and search the result under the merchant's Products page.

Header row required, columns in any order:

`sku, ean, title, size, colour, brand, material, photo_links, expected_parts`

- `sku` and `title` are required. SKUs must be unique within the file.
- `ean` is optional; when present it must be 8, 12, 13 or 14 digits.
- `photo_links` are URLs; `photo_links` and `expected_parts` hold several values separated by `|`.

## Scanning and checking

- **Operator account:** sign in as the admin, open Users, and create a user with the role Operator (no merchant). The operator signs in and lands on `/scan`. Admins can use the scan screens too, through the "Scan" link in the admin bar and "Back to admin" on the scan screens.
- **Pick the merchant:** at the top of `/scan`, choose the merchant whose parcel you are working on. The choice is remembered in a cookie for this browser; scans and searches look only in that merchant's catalog. If only one merchant exists it is used without choosing.
- **What a scan matches:** the code is tried as an exact EAN first (a 12-digit UPC and the same code with a leading 0 count as equal), then as an exact SKU, then as a text search (SKU prefix or part of the title). One match opens the check screen directly; several show a list to pick from (the first 20, with the total); none shows "not found", naming another merchant if the code exists in their catalog, and a button to record the garment as unidentified. Inactive products are still matched and marked "inactive".
- **Checking:** the check screen shows the catalog product beside the checklist. Every check must be answered before saving; when the overall condition is not "No flaws" at least one flaw must be chosen. Saving creates an item with status in progress and opens the photos screen (see "Photos and grading").
- **Handheld scanner:** it types the code like a keyboard, so it must be set to send Enter (carriage return) after the code. Keep the cursor in the scan field on `/scan`; the page focuses it by itself.
- **Camera scanning:** on `/scan`, press "Scan with camera" (after choosing a merchant), allow the camera, and hold the barcode inside the frame. When the same code is read twice in a row the camera closes and the screen behaves exactly as if the code had been typed. It reads EAN-13, EAN-8, UPC-A, UPC-E, Code 128, Code 39, ITF and QR codes, and works in Chrome, Edge, Firefox and Safari (iPad, iPhone). Use the torch button in poor light when the device offers it. The decoder (`barcode-detector`, built on zxing-wasm) loads only when the panel opens; its WebAssembly file is copied from `node_modules` to `public/vendor/` by `scripts/copy-zxing-wasm.mjs` on install, dev and build, and is served by this app, so no third-party host is called.
- **Camera needs HTTPS or localhost:** browsers only allow cameras on `https://` pages or on `localhost`. To use a phone or tablet on the same network, run `pnpm dev:lan` instead of `pnpm dev`. It starts the dev server over HTTPS, prints the address to open on the device (`https://<computer address>:3000`), and sets the sign-in origin for that run, so `.env` needs no change. The first run downloads a tool to create a local certificate and may ask for your password; the device shows a certificate warning on the first visit, choose to continue. If the device cannot connect at all, allow incoming connections for `node` in the macOS firewall, and check that the Wi-Fi lets devices reach each other (office and guest networks often do not; a phone hotspot does). In production use a normal HTTPS address.
- **Volume:** a handheld scanner (above) is still faster than the camera for large batches.

## Photos and grading

After the checklist (or the unidentified note) the operator takes the fixed photos, sees the grade and the merchant's action for it, and saves the item.

- **Shots:** Tag and label, Front, Back, and Flaw close-up. A garment matched to a catalog product needs Tag and label, Front and Back, plus Flaw close-up when any flaw was ticked. An unidentified garment needs Front and Back; the other two are optional. "Continue" stays disabled until the required shots exist. A retake replaces the earlier photo and deletes its file. On a tablet or phone the capture button opens the native camera; on a laptop it opens a file picker.
- **What is stored:** each upload is rotated by its EXIF orientation, stripped of all metadata (including location), resized to at most 1600 px on the long edge and saved as JPEG. The browser shrinks each photo before upload (long edge 1600 px, JPEG); the server refuses files over 4 MB and files that are not images are refused with a message.
- **Resume and discard:** an in-progress item stays under "In progress" on `/scan` and reopens at the photos screen, or at the result screen when all required photos exist. The operator who created it (or an admin) can discard it from the photos or result screen; the item, its answers, photo rows and files are deleted. A saved item cannot be changed.
- **Saving:** "Save and scan next" stores the grade, the action text as it was at that moment (later changes to the merchant's actions do not touch saved items) and the save time, and returns to Scan.

### Grade rules

The worst matching rule wins, in the order X, D, C, B, A. The result screen lists the reasons.

| Grade | When |
|---|---|
| X | No catalog product (unidentified), or style, colour or size does not match the catalog, or the checklist is empty |
| D | Overall condition is "not sellable" |
| C | Overall condition is "needs cleaning or repair", or an expected part is missing, or the care label or brand label is missing |
| B | Overall condition is "minor flaw", or hang tags removed, or the garment shows signs of wear, or the size label is missing |
| A | None of the above |

The rules are in `src/lib/grading.ts` (tests in `src/lib/grading.test.ts`); change them there. They are a first version to confirm after the 100-garment test. The operator cannot override a grade. The action text per grade is the merchant's own setting.

### Where photos are kept

Photos are files on local disk under `PHOTO_STORAGE_DIR` (default `./storage` in the project folder, git-ignored; see `.env.example`). Each file is named `photos/<item id>/<shot>-<random>.jpg`, and the database holds the path. **Back up the storage folder together with the database**: either one alone leaves items with missing photos or files with no item. Photos are never public: `/photos/<id>` answers only to a signed-in user with access (the operator who created the item, any admin, or a user of the item's merchant, once the item is saved) and returns "not found" to everyone else. Storage sits behind a small interface (`src/lib/photos/storage.ts`) so an object-storage driver can replace the disk driver when hosting is chosen.

## Merchant dashboard

- **Who sees it:** a user with the role Merchant. Create one under Users in the admin area: choose the role Merchant and the merchant it belongs to. On sign-in they land on `/items`. The merchant always comes from the user's account; a merchant id in the address is ignored. A merchant user whose account has no merchant sees a "not linked to a merchant" message.
- **What they see:** only saved items of their own merchant, newest first, 50 per page, with the front photo as thumbnail (else the first photo taken). Items still in progress appear nowhere, including the counts, the export and the photos. The grade chips show how many items per grade match the current search and dates (the grade filter itself does not change them).
- **Filters:** grade (one or several), saved from and to (whole days, in the business time zone, both ends included), and a search box over SKU (starts with), product title (contains) and order number (starts with). Everything is in the address, so a filtered view can be bookmarked; paging, "Back to items" and the export keep the filters.
- **Item report:** `/items/<id>` shows grade, the action saved with the item, the reasons, the catalog product, the inspection photos (each opens full size in a new tab), the checklist answers with readable labels, flaws, order number, note, operator and times. An unidentified item shows its note in place of the product.
- **Export:** "Export CSV" downloads every item matching the current filters (up to 50,000 rows) as UTF-8 with a byte order mark, so Excel opens it correctly. Columns: Saved at (with the business-zone offset), Item ID, Grade, Action, Reasons, SKU, EAN, Title, Size, Colour, Brand, Order number, Note, Flaws, Operator, and one column per shot (Photo: Tag and label, Front, Back, Flaw close-up). Cells starting with `=`, `+`, `-`, `@`, tab or carriage return get a leading apostrophe so a spreadsheet does not run them as formulas. The photo columns hold links; a link opens the photo only for a signed-in user with access, otherwise the answer is "not found". Links use the address the export was requested from.
- **Admin:** an admin opens `/items`, picks a merchant and sees what that merchant sees (`/items?merchant=<id>`), including detail and export.

## Usage for invoicing

`/admin/usage` (admin only, linked in the admin bar) lists every merchant for a chosen month: its tier, the number of saved items, the split by grade A, B, C, D and X, and how many were unidentified (no catalog product), with a total row and a "Download CSV" button (`/admin/usage/export?month=YYYY-MM`).

- **What is counted:** saved items only, by save date. In-progress items are not counted.
- **Month and time zone:** a month runs from midnight on the 1st to midnight on the 1st of the next month in the business time zone `APP_TIME_ZONE` (default `Europe/Tallinn`; set it in `.env`, see `.env.example`). An item saved at 00:30 on 1 March local time belongs to March even when the server runs in UTC. The same zone is used for all dates on the dashboard and in the exports.
- **Tier:** the tier shown is the merchant's current tier. If a tier changed during the month, adjust the invoice by hand.

## Demo data

A repeatable command fills the local database with a small world to try the platform as every kind of user, and another removes it again.

```bash
pnpm db:demo          # removes any demo data, then creates it (safe to run twice, about 10 seconds)
pnpm db:demo:remove   # removes it
```

- **Password:** every demo user has the value of `DEMO_USER_PASSWORD` in `.env` (at least 12 characters; the name is in `.env.example`). If it is missing the command stops. Read the value from your `.env`; it is never printed or stored anywhere else.
- **What it creates:** two companies, three merchants, 54 products (3 inactive), eight users, 66 saved items (grades A to X, with inspection photos spread over the last six weeks) and 3 items in progress for the Nordic operator. Everything goes through the same library functions the app uses.
- **Catalogs:** `samples/demo/*.csv`, which also work as upload examples. Their photo links point at `http://localhost:3000`; the command replaces that with the origin in `BETTER_AUTH_URL` before importing, so the links follow that origin. The catalog images are generated by the command into `public/demo/catalog/` (git-ignored, removed by `pnpm db:demo:remove`). A running `next start` serves new files in `public/` only after a restart; `pnpm dev` serves them at once.
- **Photos:** inspection photos are written to the normal photo storage (`PHOTO_STORAGE_DIR`, default `./storage`), so the running app serves them.
- **What is touched:** only the companies "Nordic Outfitters" and "Urban Thread" (with their merchants, products, items, answers, photos and photo files) and users whose email ends in `demo.test`. Your own data (the Demo Merchant, your admin and operators, their items and sessions) is never changed, and `pnpm test:clean` and `pnpm test` leave the demo data alone. If a user outside the demo domain has been added to a demo company, the remove command stops and names them instead of deleting anything.

| Email | Role | Company or merchant | Try |
|---|---|---|---|
| `manager@nordic.demo.test` | Merchant admin | Nordic Outfitters | Two merchants (Tallinn Store, tier Prepare; Riga Store, tier Check), products with photos, users, usage; create a merchant or an operator |
| `bench@nordic.demo.test` | Operator | Nordic Outfitters | Scan or type an EAN such as `4799100000053`; three items waiting under "In progress" (no photos, some photos, ready to save) |
| `viewer.tallinn@nordic.demo.test` | Merchant viewer | Tallinn Store | Item list (two pages), filters, item reports with photos, CSV export |
| `viewer.riga@nordic.demo.test` | Merchant viewer | Riga Store | A shorter list for the other branch |
| `manager@urban.demo.test` | Merchant admin | Urban Thread | One merchant (Online Shop, tier List-ready) and nothing of Nordic |
| `bench@urban.demo.test` | Operator | Urban Thread | Scan; the selector offers only Online Shop |
| `viewer.online@urban.demo.test` | Merchant viewer | Online Shop | The same list view with Urban Thread's own action texts |
| `ops@demo.test` | Operator | none (platform) | Scan for any merchant, including your own Demo Merchant |

The platform admin (the account from your seed) sees all of it, for example the usage page for the current month. EANs of the demo catalogs start with `47991`, `47992` and `47993`.

## Companies, merchant admins and roles

A **company** groups the merchants (branches) of one store. Every merchant belongs to exactly one company. All access rules live in `src/lib/access.ts`; pages, actions and libraries ask it and never compare roles or ids themselves.

| Role | Belongs to | Can do |
|---|---|---|
| Platform admin (`ADMIN`) | no company | Everything, in every company. The only role that creates companies, their first merchant admin, platform admins and operators without a company. |
| Merchant admin (`MERCHANT_ADMIN`) | one company | Inside that company only: create and edit merchants (name, tier, action per grade), upload catalogs, see products, create merchant admins, operators and merchant viewers, see items, exports and usage, and use the scan screens. |
| Operator (`OPERATOR`) | a company, or none | Scan and check, save items. With a company: only that company's merchants. Without a company: every merchant. |
| Merchant viewer (`MERCHANT`) | one merchant | See that merchant's saved items, their reports and the export. |

- **Creating a company:** the platform admin opens Companies, creates the company, opens it and creates its first merchant admin (email, name, initial password). That user signs in and lands on Merchants, seeing only their own company.
- **What a merchant admin does alone:** creates the merchants of the company, sets their tier and grade actions, uploads catalogs, and creates more merchant admins, operators and viewers (a viewer is tied to one merchant of the company). A merchant with the same name may exist in another company. A merchant admin never sees another company's merchants, products, users, items, photos or usage, and cannot pick a company: everything they create is placed in their own.
- **Two kinds of operator:** an operator created by the platform admin without a company works for every merchant, as before. An operator created by a merchant admin belongs to that company and sees only its merchants in the scan selector; a code that exists only in another company's catalog shows a plain "not found".
- **Not possible, on purpose:** there is no public sign-up; a merchant admin cannot create a platform admin, a company or a user in another company; a merchant or a user cannot be moved to another company; users cannot be deleted or disabled (the platform admin does that in the database for now). The initial password is set by whoever creates the user. An email address is unique across all companies, so creating a user with a taken address fails; a merchant admin is told only that the address cannot be used.

## Hosting on Vercel

The trial setup is Vercel (Hobby) for the app, TiDB Cloud Starter for the database and Cloudflare R2 for photos; login stays inside the app. The step-by-step checklist with every environment variable is `docs/deploy-vercel.md`.

- **Redeploy:** `git push`; Vercel builds with `pnpm install` and `pnpm build` (no database or secrets needed). Migrations are never run by the build: when a release adds a folder under `prisma/migrations`, back up, then run `set -a; . ./.env.hosted; set +a; pnpm exec prisma migrate deploy` from the laptop, then push. Environment variable changes need a redeploy.
- **Back up:** from the laptop, `set -a; . ./.env.hosted; set +a; pnpm backup` (with `BACKUP_DB_MODE=image` in `.env.hosted` it needs only Docker, no local `mysqldump`). It writes the database dump and every photo from the bucket to `./backups/`. Restore with `pnpm restore -- backups/<timestamp>` into an empty database and bucket. On TiDB the dump reads the tables one after another instead of in one snapshot (TiDB does not support `mysqldump --single-transaction`), so back up when nobody is saving items. Details: `docs/runbook-backup-restore.md`. TiDB Cloud's own backups cover the database only.
- **Limits of the free plans** (checked against the providers' documentation on 2026-12-23; they can change):
  - **Vercel Hobby:** for personal use (the non-commercial restriction is in Vercel's terms of service; unconfirmed on the documentation pages read), so a company's real operations need Pro. Request bodies up to 4.5 MB (photos are shrunk in the browser to fit; catalog CSV files are limited to 4 MB); function duration 300 s default and maximum with Fluid Compute; 2 GB memory; 1,000,000 function invocations, 4 CPU-hours and 100 GB data transfer a month; a team that exceeds its included usage can be paused for 30 days. Streamed responses are not limited, which is why the CSV export streams. Pages: vercel.com/docs/functions/limitations, vercel.com/docs/plans/hobby, vercel.com/docs/limits/fair-use-guidelines.
  - **TiDB Cloud Starter:** 5 GiB row storage and 50 million request units a month per instance, up to five free instances per organisation; connections require TLS 1.2 or 1.3. Page: docs.pingcap.com/tidbcloud/select-cluster-tier and docs.pingcap.com/tidbcloud/secure-connections-to-serverless-clusters. The connection limit and what happens when the quota runs out or the instance sits idle are unconfirmed; check the console.
  - **Cloudflare R2:** free each month, 10 GB-month of Standard storage, 1 million Class A (write and list) operations, 10 million Class B (read) operations, no egress fees. Page: developers.cloudflare.com/r2/pricing. A stored photo is at most 1600 px (typically a few hundred KB, so 10 GB holds tens of thousands); every photo view is one read operation.

## Backup and restore

`pnpm backup` writes a database dump, a tar of the photos and a manifest to `./backups/<UTC timestamp>/`. `pnpm restore -- <folder>` restores into an empty database and photo folder. `pnpm backup:verify` rehearses the whole cycle in a throwaway container. See `docs/runbook-backup-restore.md`.
