# Platform admin guide

For the owner. You are the only person who can create companies, see every company, and delete companies and merchants. Your top bar shows **Companies**, **Merchants**, **Users**, **Usage**, **Items** and **Scan**.

Two words: a **company** is a store group; a **merchant** is one branch of it. A **merchant admin** runs one company: its branches, catalogs and users.

## 1. Onboard a new company

1. Sign in. Open **Companies**.

   ![The companies page](images/pa-01-companies.png)

2. In **Create company** type the company name (the name must be unique) and tap **Create company**.
3. Tap the company name in the table to open it. You see its merchants and users, and **Create merchant admin** on the right.

   ![A company page](images/pa-02-company.png)

4. Type the email and name of the person who will run the company, and an initial password of at least 12 characters. Tap **Create merchant admin**. Hand the password over separately from the web address, in person or by a different channel, and never write it in an email together with the email address.
5. Tell them to sign in. They cannot change their own password; you or their merchant admin can set a new one (section 3), so choose a strong one in step 4.
6. They land on **Merchants** and see only their own company. From there they create their branches, upload the catalogs (the merchant guide explains it, with the CSV template), and create their operators and viewers. If you prefer to do the first branch for them, open **Merchants**, fill **Create merchant** and pick the company.
7. Check: ask them to sign in; open **Users** yourself and see the company's users; open **Merchants** and see the branches.

For a bench operator who works for several companies, open **Users**, choose the role **Operator** and leave Company on **Any company**. That operator can scan for every merchant. If you pick a company, the operator can only see that company's merchants.

![Users, with the Create user form](images/pa-04-users.png)

## 2. Monthly usage and invoicing

1. Open **Usage**. It lists every merchant of every company for the chosen month, with its tier, the total number of saved items, how many in each grade A, B, C, D and X, and how many were unidentified garments.

   ![The usage page](images/pa-05-usage.png)

2. Choose the month with the **Month** box and **Show**, or use **Previous month**.
3. Tap **Download CSV**. The file has the columns Month, Merchant, Tier, Total, A, B, C, D, X, Unidentified, one row per merchant. Invoice from the Total and the tier.

Things to know:

- Counts are saved items by the day they were saved, in the business time zone (Europe/Tallinn unless the setting was changed). Items still in progress are not counted.
- The tier is the merchant's tier now. If you changed a tier in the middle of the month, adjust that invoice by hand.
- Do the invoice run on the first working day of the month, before anyone changes a tier.

To check a figure, open **Items**, choose the merchant, and filter with **Saved from** and **Saved to**. The count at the top should match.

## 3. Someone left, or forgot a password: manage users

Open **Users**. Every user except you has **Disable** (or **Enable**), **Reset password** and, when they have no items, **Delete**. The **Status** column shows Active or Disabled.

![Users, with the row actions](images/pa-04-users.png)

- **Disable** when someone leaves. They cannot sign in (the sign-in page says "Invalid email or password", as for a wrong password) and every session they have open stops working at once. Their items, photos and name on saved items stay. **Enable** gives access back.
- **Reset password**: type a new password of at least 12 characters and tap **Set password**. All of that person's sessions end. Nothing is emailed: hand the password over in person or by a different channel. It is not shown again.
- **Delete** only works for a user who has never saved or started an item; otherwise the screen tells you to disable instead. You are asked to confirm.
- You cannot disable or delete yourself, and the last enabled platform admin cannot be disabled or deleted.
- A merchant admin can do the same for the users of their own company and its merchants' viewers, never for a platform admin.

Do this for a merchant admin first when they leave: they can create other users.

### Delete a merchant or a company

A seeded or practice merchant can be removed. On the merchant's page, **Delete merchant** asks you to confirm and names what goes (the merchant and its products). It is refused when the merchant has any saved or started item, or still has users. A company can be deleted from its page when it has no merchants and no users. Merchant admins cannot delete merchants or companies.

## 4. Backups and restore

- A backup is one folder with a database dump, a copy of the photos and a manifest. The command is `pnpm backup`. It should run every night and before every update that changes the database. Keep the copies for 14 days and copy them off the machine.
- To confirm that backups work, `pnpm backup:verify` takes a backup and restores it into a throwaway database, then prints PASS or FAIL. Run it after any storage change.
- To restore, follow the step-by-step in the runbook: `docs/runbook-backup-restore.md`. In short: create an empty database and photo store, run `pnpm restore -- backups/<timestamp>`, check the counts it prints, then start the app. The restore refuses to write into a database or bucket that already has data, so it cannot overwrite by accident.
- Up to a day of work can be lost between nightly backups. A restore brings back the system as it was at the time of the backup.

For hosting steps, updates and rollback, see the deployment guide: `docs/deploy-vercel.md` for the Vercel trial, `docs/deployment.md` for a container host.

## 5. Other things you do

- **Change a tier or the action texts for a merchant:** open the merchant under **Merchants**, edit, **Save**. Items already saved keep their old action text.
- **Look at any company's items:** **Items**, choose the merchant, **Show**.
- **Practice data:** users whose email ends in `demo.test` and the companies Nordic Outfitters and Urban Thread belong to the practice data. Never create them in the real system.

## Not available yet

- Disabling or deleting users, resetting passwords, changing your own password, deleting or renaming companies and merchants, moving a merchant to another company.
- Email of any kind: invitations, password resets, notifications.
- Public sign-up (on purpose).

Plan around them: choose a good initial password, keep a list of who has access, and ask the maintainer for the rest.
