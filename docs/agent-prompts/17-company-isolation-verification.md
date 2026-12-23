# Package 17: isolation between companies, fixes and README

Model: Sonnet. Runs last in this change, alone.

Read `docs/agent-prompts/00-conventions.md`, `docs/plan-merchant-admins-and-companies.md`, then `src/lib/access.ts` and every file that imports it, and all of `src/app/**`.

You did not write this code. The change gave a new role, the merchant admin, the power to manage a company, and limited some operators to a company. The single question that matters: can anyone reach, change or learn about data of a company that is not theirs? Packages 16a and 16b were written in parallel by agents who never saw each other's work. Find what does not hold, fix it, and report honestly.

## Tasks

1. Review as an attacker who has a valid merchant admin account in company A.
   - List every page, layout, server action and route handler under `src/app/**` in a table: its path, which roles it admits, every id it accepts (from the path, the query, the form, a cookie, or bound arguments), and which access library call guards each id. Any row with an id and no guard is a finding. Include the table in your report.
   - Search for remaining direct role or id comparisons outside `src/lib/access.ts` (`role ===`, `merchantId ===`, `companyId ===`, `requireRole("ADMIN")` on data that a merchant admin should reach, and `prisma.` queries in `src/app/**` that select merchants, products, users, items or photos without a scope).
   - Look specifically at: server actions whose id is a bound argument or a hidden form field; lists that count or name things across companies (user counts, merchant pickers, the "code is in the catalog of X" hint, usage totals, error messages that reveal a name exists such as "A merchant with this name already exists" across companies or "A user with this email already exists"); the session's `companyId` being stale after a change; and a merchant admin creating a user and thereby gaining something they did not have (for example a platform operator with no company).
   - On the email message: a globally unique email necessarily reveals that an address is registered. Decide whether the wording can be made no more revealing than it must be, and say what you chose.
2. Build the plan's verification set with the prefix `T17`: companies A and B, each with a merchant admin, two merchants with a small catalog, a company operator and a viewer, saved and in-progress items with a few real photos in both companies; plus a platform operator. Run the plan's verification steps 1 to 8: the screens in a real browser, the refusals over plain HTTP with real sessions.
3. The id matrix: a script that, signed in as merchant admin A, operator A and viewer A in turn, requests every route from your table with company B's ids substituted (merchant, product, item, photo, user, company) and posts every server action with B's ids, and records the status and whether anything of B appeared in the response body (search the body for B's names, emails, SKUs and ids). Then confirms in the database that nothing of B changed. Report the matrix as counts per actor (tried, refused, leaked) and list every leak.
4. Regression for existing roles: the platform admin can still do everything across both companies; the existing data from before the change (the Demo Merchant under its new company, its 12 products, the existing users and any items) still works: sign-in for the existing operator cannot be tested without its password, so check it at the library level by reading its row and scope.
5. Fix what you find, in the smallest sound way, wherever it is; a leak is fixed even if the file belongs to an earlier step. Add a library test for each leak that is fixable at library level.
6. `README.md`: a "Companies, merchant admins and roles" section: the four roles in a table with what each can do, how the platform admin creates a company and its merchant admin, what a merchant admin can then do alone, the two kinds of operator, and what is deliberately not possible (no sign-up, no moving merchants between companies, no deleting users).
7. Final state: delete every `T17` company, merchant, user, product, item, answer and photo, and their files; delete only the sessions of users you created; leave everything else exactly as you found it (record the counts at the start and compare at the end). Stop only a server and a browser you started.

## Done when

`pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test` and `pnpm build` pass, and your report gives the route table, the matrix counts, every finding with its fix, each verification step as ran and passed, ran and failed or not run (with the reason), what was only read and what was not checked, and the database counts at the start and at the end.
