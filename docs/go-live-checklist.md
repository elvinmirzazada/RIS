# Go-live checklist

For the owner, on the day. Tick in order. Each line says who does it: **Owner** (you), **Maintainer** (whoever runs the host and database), **Bench lead** (the person running the bench test), **Merchant** (a pilot merchant's contact).

Do not skip a line. If one fails, stop and fix it before the next.

For hosting steps use the deployment guide: `docs/deploy-vercel.md` for the Vercel trial, `docs/deployment.md` for a container host. This list does not repeat them. Backup and restore commands are in `docs/runbook-backup-restore.md`. The bench test is in `docs/bench-test-protocol.md`.

## A. Before the day (staging)

- [ ] **Owner.** Production and staging are two separate setups: their own database, photo store, `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`. Nothing is shared.
- [ ] **Owner.** The local database password that appeared in agent output earlier has been rotated. Staging and production use fresh secrets generated for them. No secret is written in a document, chat or the code.
- [ ] **Maintainer.** Staging is deployed and running from the same build as production will be.
- [ ] **Maintainer.** A backup taken on staging has been restored into an empty database and photo store, and the item and photo counts matched (restore rehearsal). Date: ________
- [ ] **Bench lead.** The real bench test of 100 garments passed on staging, with the pass criteria of the protocol met, and the tally was sent back and reviewed. Date: ________ Result: ________
- [ ] **Owner.** Problems found in the bench test are fixed or accepted in writing.
- [ ] **Owner.** The three guides are read by one person from each audience: a bench worker (operator walkthrough), a merchant staff member (merchant guide), you (platform admin guide). Anything unclear is corrected.

## B. Production setup

- [ ] **Maintainer.** Hosting, database and photo storage are created in an EU region, following the deployment guide. Every variable the guide lists is set on the production host.
- [ ] **Maintainer.** The database migration has been applied to production (the guide gives the command). Migrations never run by themselves when the app starts.
- [ ] **Maintainer.** The first platform admin was created with the seed command, from the admin email and password variables. Afterwards the admin password variable is removed from any place it was kept.
- [ ] **Owner.** Sign in as the platform admin on the production address. The top bar shows Companies, Merchants, Users, Usage, Items and Scan.
- [ ] **Maintainer.** Health check: open `/api/health` on the production address. It answers `{"status":"ok"}`. Any other answer: stop and read the host log.
- [ ] **Maintainer.** The address is https, and the sign-in works from the real address on a tablet.
- [ ] **Maintainer.** The camera panel opens on the bench tablet at the production address (camera scanning works only on https).

## C. Backups

- [ ] **Maintainer.** The nightly backup is scheduled on production and has run at least once. The folder exists with the dump, the photo archive and the manifest.
- [ ] **Maintainer.** Backups are copied off the machine or kept by the provider in a second place, for 14 days.
- [ ] **Maintainer.** One restore from a production backup was rehearsed into an empty test database and photo store (not into production). Counts match. Date: ________
- [ ] **Owner.** You know where the backups are and who restores them. Name: ________

## D. Real data

- [ ] **Owner.** Create the company of each pilot merchant (platform admin guide, section 1) and its merchant admin. Hand over the password separately from the address, in person or by a different channel. Record who got which account.
- [ ] **Merchant.** Each pilot merchant sends a real catalog export. The merchant admin (or you) uploads it. The upload shows "Added n" with no errors and the product count matches the file.
- [ ] **Owner.** Open **Products** for each merchant and check a few products against the file: SKU, size, colour, EAN.
- [ ] **Bench lead.** Scan three real garments per merchant on the production address. Each finds its product. Do not save these test items; discard them, or if saved, note them so they are not invoiced.
- [ ] **Owner.** Each merchant has set the action text for every grade (A, B, C, D, X) and the tier is correct.
- [ ] **Owner.** Create the bench operators and the merchant viewers, with strong initial passwords handed over separately from the address. Never put a password into the same message as the address. List who has access: ________
- [ ] **Owner.** Each user signs in once while you watch (or confirms by phone). Operators land on Scan, viewers land on Items, merchant admins land on Merchants.

## E. Demo data absent from production

- [ ] **Owner.** The practice-data command (`pnpm db:demo`) was never run against production. Open **Users**: no email ends in `demo.test`. Open **Companies**: no Nordic Outfitters or Urban Thread.
- [ ] **Owner.** The seed creates the "Demo Company" and its "Demo Merchant" only when `SEED_DEMO_MERCHANT=true`. If they exist (from an earlier seed), open **Merchants**, the Demo Merchant and **Delete merchant**, then **Companies**, Demo Company and **Delete company**; both are refused while they hold items or users.
- [ ] **Owner.** No test item from section D remains counted in **Usage** for the month, or you have noted what to subtract.
- [ ] **Owner.** Nobody uses a practice password. No shared password is reused across users.

## F. The day

- [ ] **Owner.** Do a last backup before the pilot starts: `pnpm backup` (or the provider's snapshot plus the photo copy). Note the folder name: ________
- [ ] **Bench lead.** The tablet, scanner and light are ready. Printed operator walkthroughs are on the bench.
- [ ] **Owner.** Tell the merchants and the bench that real work starts now. Decision to go live: Date ________ Time ________ Signed: ________

## G. First-day watch list

Check these at the start, at midday and at the end of the first day, and again the next morning.

- [ ] `/api/health` still answers ok.
- [ ] Items are being saved: **Usage** (or **Items** for a merchant) counts rise with the bench count.
- [ ] A random saved item opens, its photos show, and the front photo is not missing. Open five in the first hour.
- [ ] Nobody is stuck on "too many attempts" or signed out unexpectedly. If one address is blocked, many operators share an address behind a proxy: see the "when something fails" section of the deployment guide.
- [ ] Photo uploads are not failing. Ask the bench lead after the first hour.
- [ ] No operator is losing checklist answers by reloading. Remind them.
- [ ] The nightly backup ran overnight and the new folder is complete.
- [ ] A merchant viewer finds an item and exports the CSV. The row count matches.
- [ ] Write down every problem with the time, the screen and what the operator did.

## H. Rollback

Decide before the day who may call it, and the rule: stop and roll back if items are lost, photos are missing, or the bench cannot work for more than 30 minutes and no quick fix exists.

- [ ] **Owner.** Name who decides: ________
- [ ] **Maintainer.** Without a database change in the release: deploy the previous version, then check health and sign in.
- [ ] **Maintainer.** With a database change: redeploy the previous version only if it still works with the new database. Otherwise restore the backup from section F into an empty database and photo store (runbook), start the previous version, and accept that work done since that backup is lost.
- [ ] **Owner.** Tell the bench to write down what they did while the system was down, and enter it again afterwards. Tell the merchants.
- [ ] **Maintainer.** After a rollback, take a new backup and run the health check before reopening the bench.
