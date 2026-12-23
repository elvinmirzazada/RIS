# Bench test protocol: 100 garments

One day, one operator, one second person who grades independently. Print this page and the tally sheet below.

## Prepare (the day before)

- Staging app running from the production image, a loaded catalog of the pilot merchant (at least 120 products, with EAN codes), photo storage working. Open `/api/health` and see it answer ok.
- One operator account and one merchant viewer account for that merchant. Sign in once on the tablet and check the picture of a catalog product loads.
- Tablet with a working camera, charged, on the bench Wi-Fi; the barcode scanner paired and tested in the Scan field; a bench table with light for photos.
- 100 returned garments of the pilot merchant, laid out in the mix below. The second person checks each garment first and writes the expected grade on a sticky note (not shown to the operator).

| Group | Garments | Found by |
|---|---|---|
| Clean, expected A | 55 | |
| Small flaw or tags removed, expected B | 20 | |
| Needs repair or part missing, expected C | 10 | |
| Not sellable, expected D | 4 | |
| Wrong item (does not match the catalog photo or size), expected X | 6 | |
| Cannot be identified (no code, no match), recorded as unidentified, expected X | 5 | not found |
| Scan the barcode | 70 | |
| Type the SKU | 15 | |
| Search by title and pick from the list | 10 | |

The 5 unidentified garments are part of the 100, so 95 are identified (70 + 15 + 10) and 5 are not found.

## Run

1. Operator signs in on the tablet and opens Scan. Mix the 100 garments so the groups are not in blocks.
2. For each garment: find it (scan, SKU or title), answer the checklist, take the photos (three, a fourth close-up for a flaw; two for unidentified), read the grade, tap Save and scan next.
3. The second person starts a stopwatch when the operator picks up the garment and stops it when Scan is ready again. Write the seconds in the tally.
4. Do these on purpose, once each: leave one garment half done and resume it from "In progress"; discard one garment; retake one photo; sign out and in during one garment; carry one garment through a Wi-Fi dropout (walk to a weak spot) and note what happens.
5. Note every problem as it happens: what was on screen, what the operator tried.
6. At the end the merchant viewer finds five named garments in Items (by SKU or order number) and the time to reach each is written down. Export the CSV and count the rows.

## Write down per garment (tally sheet)

| # | Found (E/S/T/N) | Grade given | Grade expected | Seconds | Problem (none, or a few words) |
|---|---|---|---|---|---|
| 1 | | | | | |
| 2 | | | | | |
| ... to 100 | | | | | |

E = scanned EAN, S = typed SKU, T = title search, N = not found.

## Pass criteria

- 100 garments finished (saved or deliberately discarded), no error screen, no lost garment: saved items in Items equals garments minus discards.
- Grade given equals grade expected for at least 95 of 100; every difference is explained in the notes (a wrong answer, or a rule that does not match what the second person sees).
- Median 60 seconds or less per garment from pick-up to Scan ready; no garment over 3 minutes without a problem noted.
- At most 2 garments need a retry of a photo because of a failed upload.
- Any garment is found in Items within 60 seconds; CSV rows equal the item count shown.
- No photo is missing for a saved item (open 10 at random).

## Send the result back

Photograph or scan the tally sheet and send it with: the date, tablet and scanner model, the Wi-Fi situation, the CSV export, and the list of problems with screenshots if you have them. Do not delete the test items until the result has been reviewed.
