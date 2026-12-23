# Merchant guide: your returned items

For store staff who check the results once a day, on a laptop or a phone. The last part is for the merchant admin, the person who manages the company's branches, catalogs and users.

## 1. Sign in

Open the address you were given and sign in with your email and the password you were handed separately. Passwords are never sent in this guide. After sign-in you land on your list of items. Tap **Sign out** at the top right when you leave a shared computer.

If your page says "Your account is not linked to a merchant", tell your administrator.

## 2. The item list

The list shows every item the bench has finished for your branch, newest first, 50 per page. An item appears here only after the operator has saved it, never while it is still being checked.

![The item list](images/mg-02-items.png)

Each row shows a small photo, the date it was saved, the **grade**, the product, SKU, size, colour, the order number if the operator entered one, and the **action**: what to do with the garment.

The coloured letters above the list show how many items have each grade for the dates and search you chose.

### Filter and search

- **Grade**: tick one or more letters, then tap **Apply**.
- **Saved from / Saved to**: whole days, both included.
- **Search**: a SKU (the beginning), part of the product title, or an order number (the beginning).
- **Clear** removes all filters.

![Filtered to grade B](images/mg-03-items-filtered.png)

The address in the browser holds your filters, so you can bookmark a filtered view.

On a phone, the same list is shown as cards, and the top bar folds into a **Menu** button.

![The list on a phone](images/mg-06-phone-items.png)

## 3. The item report

Tap a row to open its report.

![An item report](images/mg-04-item-report.png)

From the top:

- the **grade** and **What to do**, the action your company set for that grade;
- **Why**, the reasons for the grade, for example "Minor flaw" or "Hang tags removed";
- **Inspection photos**: tag and label, front, back, and a flaw close-up when there was a flaw. Tap a photo to open it large in a new tab;
- **Product**: the catalog product the garment was matched to, with the catalog photo;
- **Checklist**: every question the operator answered, and the flaws found;
- **Details**: order number, note, who checked it and when.

An unidentified garment, one that could not be matched to a catalog product, has a note instead of a product and is always grade X.

Tap **Back to items** to return to the list with your filters still in place.

## 4. Export

On the item list, tap **Export CSV** (top right; on a phone it is next to the title). You get a spreadsheet file with one row per item for the filters you have set at that moment. Without filters it holds everything.

![The Export CSV button](images/mg-05-export.png)

The columns: Saved, Item id, Grade, Action, Reasons, SKU, EAN, Title, Size, Colour, Brand, Order number, Note, Flaws, Operator, and a link for each of the four photos. The photo links open only for people who are signed in and allowed to see the item.

If you filter first (for example "Saved from" the first of the month), the file holds only those items. Check the count: the number of rows equals the item count shown at the top of the list.

## 5. What the grades and actions mean

| Grade | Meaning | Typical reasons |
|---|---|---|
| **A** | As new, matches the catalog | Nothing found |
| **B** | Sellable, with a small difference | Hang tags removed, signs of wear or washing, a minor flaw, size label missing |
| **C** | Needs cleaning or repair first | Brand or care label missing, a part missing, needs cleaning or repair |
| **D** | Not sellable | Operator judged it not sellable |
| **X** | Wrong item, or could not be identified | Style, colour or size does not match the catalog, or no catalog product |

The system gives the worst grade that applies, and the operator cannot override it. The **action** next to each grade is your company's own text (for example "Restock at a 20% discount"). It is copied into each item when it is saved, so changing the text later does not change items already saved.

---

# For the merchant admin

You manage one company: its merchants (branches), their catalogs, their users and their settings. After sign-in you land on **Merchants**. The top bar shows **Merchants**, **Users**, **Usage**, **Items** and **Scan**, and your company name. You see only your own company.

## Branches (merchants)

**Merchants** lists your branches with tier, number of active products and users. To add one, fill **Create merchant** (a name and a tier) on the right and tap **Create merchant**. Open a branch by tapping its name.

![The list of merchants](images/mg-10-admin-merchants.png)

On a branch page:

![A branch page](images/mg-11-admin-merchant.png)

- **Settings**: the name, the **tier**, and **what the merchant does with each grade**, one line of text per grade A, B, C, D and X. Tap **Save**. The operator sees this text on the result screen after grading.
- **Tier** (Check, Prepare, List ready) is the service level agreed with the platform owner. It decides what the branch is charged and is shown on the Usage page. It does not change how an item is checked.
- **Products** shows the branch catalog, with search.

## Uploading a catalog

The catalog tells the operator what each garment should be. Upload it again whenever it changes.

1. Open the branch, then **Download the template** under **Catalog upload**. It is an example file you can edit in a spreadsheet program.
2. Fill one row per product. Save as CSV in UTF-8. Maximum size 4 MB.
3. Tap **Choose File**, pick your file, and tap **Upload catalog**.

The first row must name the columns. Order does not matter:

`sku, ean, title, size, colour, brand, material, photo_links, expected_parts`

| Column | Required | Notes |
|---|---|---|
| `sku` | yes | Your product code. Each SKU appears only once in the file. |
| `title` | yes | The product name the operator sees. |
| `ean` | no | The barcode number: 8, 12, 13 or 14 digits. This is what the scanner reads. |
| `size`, `colour`, `brand`, `material` | no | `size` and `colour` produce checklist questions for the operator. |
| `photo_links` | no | Full web addresses of the catalog photos, separated by a vertical bar (written as a straight line). |
| `expected_parts` | no | Extra parts the garment comes with (belt, hood), separated by a vertical bar (written as a straight line). Each makes a "present?" question. |

When it works you see "Added n, updated n, deactivated n, total n". Uploading again updates products by SKU, and products missing from the new file become inactive; nothing is deleted.

The upload is all or nothing. If any row is wrong, nothing is saved and you see a list with the row number, the column and what is wrong. Common messages and what to do:

| Message | Fix |
|---|---|
| Missing required column: sku, title | The first row does not name the `sku` and `title` columns exactly. |
| sku is required / title is required | A row has an empty SKU or title. |
| Duplicate sku "..." | The same SKU appears twice. Keep one row. |
| ean must be 8, 12, 13 or 14 digits | The barcode has letters, spaces or the wrong length. A spreadsheet program may also have turned a long number into "4.8E+12"; format the column as text. |
| Not a valid http or https URL | A photo link is missing `https://` or contains a space. |
| The file is empty / has a header but no data rows | The file has no products. |
| Invalid CSV | A quote mark is not closed. Re-save from the spreadsheet program as CSV. |

## Users

**Users** lists the people in your company and has **Create user** on the right.

![The users page](images/mg-13-admin-users.png)

1. Type the email and name.
2. Choose the role:
   - **Operator**: scans and checks returned garments for your branches.
   - **Merchant viewer**: sees the saved items of one branch, and exports them. Choose the branch.
   - **Merchant admin**: manages your company like you.
3. Type an initial password of at least 12 characters. Give it to the person in person or in a separate message, never together with the address. Ask them to keep it safe.
4. Tap **Create user**.

Each user in your company, except you and platform admins, has buttons in the list:

- **Disable** stops the person signing in and ends every session they have open at once. Their items and name on saved items stay. **Enable** gives access back.
- **Reset password**: type a new password of at least 12 characters. The person is signed out everywhere; nothing is emailed, so give it to them separately.
- **Delete** is only offered for a user who has never saved or started an item (otherwise disable instead) and asks you to confirm.

You cannot disable or delete yourself. You cannot delete merchants or companies; ask the platform owner.

## Usage and items

**Usage** shows, for a chosen month, each branch with its tier, total saved items, the split by grade and the number of unidentified garments, with a total row and a **Download CSV** button. Use **Previous month** to look back.

![Usage](images/mg-14-admin-usage.png)

**Items** (top bar) opens the same list your viewers see. Choose a branch and tap **Show**. **Scan** gives you the operator screens.
