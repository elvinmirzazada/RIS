# Design task 1: redesign the platform

For the `designer` agent (`.claude/agents/designer.md`). Not started yet.

## Goal

The platform works but looks like a prototype: default fonts, black buttons, bare tables, three slightly different top bars, and tables that do not fit a phone. Redesign it so it reads as one finished product that works as a website on a desktop and is comfortable on a phone and a tablet.

Nothing about what the platform does changes. The limits in your agent instructions apply in full.

## The owner's reference designs

The owner supplied mock-ups as the example to follow. Look at all seven before anything else:

- `docs/design-reference/boards/01-bench-tablet-scan-match-and-check.png`
- `docs/design-reference/boards/02-merchant-desktop-inspected-items.png`
- `docs/design-reference/boards/03-admin-desktop-merchants-and-usage.png`
- `docs/design-reference/boards/04-menus-by-role-desktop.png`
- `docs/design-reference/boards/05-bench-phone.png`
- `docs/design-reference/boards/06-merchant-phone.png`
- `docs/design-reference/boards/07-menus-by-role-phone.png`

The source is `docs/design-reference/returns-inspection-screens.html`, a 1 MB bundled file. Do not read it as text. If you need exact colours, sizes or spacing, open it in headless Chrome with network requests blocked and read the computed styles inside the board iframes (`section.board iframe`).

Take from them the visual language: the warm off-white page, white cards with a thin border and large radius, the green accent for the primary button, focus and selected state, the pale green and pale yellow pills, the large Yes/No segmented choices, the grade block with a big letter beside the meaning and the merchant action, the grouping of menus per role, and how each layout reorders on a phone. Your tokens and components should make the platform look like these boards.

They are examples of look and layout, not a specification of features. Where a board shows something the platform does not have (for example "Pending sign-ups", "Prices and settings", "Today's items", or scan, checks, photos and grade on one screen when the platform uses separate steps), do not build it and do not add menu entries that lead nowhere. Style the screens and steps that exist, and list in your report each place where the boards and the platform differ so the owner can decide.

## Two phases, with a stop between them

Design is a matter of taste, and the owner has not seen a proposal yet. Do not restyle all screens before they have.

### Phase 1: the system and three screens, then stop

1. Screenshot every screen as it is now at 390 by 844 (phone), 820 by 1180 (tablet portrait) and 1440 by 900 (desktop), signed in as the right role, with realistic throwaway data. Keep these as the "before" set.
2. Define the design system in `src/app/globals.css` and `src/components/ui/`:
   - tokens: a neutral scale, one accent colour, success, warning and danger colours, the five grade colours with their text colours, type scale, spacing, radii, shadows, focus ring;
   - a self-hosted font if you choose one other than the system stack;
   - components: button (primary, secondary, quiet, destructive; with a pending state), text input, select, textarea, checkbox and radio including the large segmented choice used by the checklist, form field with label, hint and error, alert, badge, grade badge and grade block, card, table with a small-screen form, page header, empty state, pagination, and one application shell with a top bar and navigation that serves the admin, scan and items areas and collapses on a phone.
3. Apply it to three screens that between them show the whole system:
   - the login page;
   - the operator's check screen (`/scan/check/[productId]`), the hardest layout: catalog product and photos beside the checklist on a tablet in landscape, and a sensible stacked order on a phone where the product stays reachable while answering;
   - the merchant's item list (`/items`), the hardest table: filters, grade counts, thumbnails and nine columns that must become something readable on a phone.
4. Write `docs/design-system.md`: the tokens with their values and purpose, each component with when to use it, the breakpoints, and the rules for tables and navigation on small screens. Short; it is the reference for whoever builds the next screen.
5. Screenshot the three screens at the three sizes and stop. Report with the paths, the decisions you made and the two or three choices you are least sure the owner will like (for example the accent colour or the density of the item list), each with the alternative you considered.

### Phase 2: the rest, after the owner agrees

Apply the system to every remaining screen: the scan page with its camera panel, unidentified, photos, result and saved item; the item report; companies, merchants, merchant detail with catalog upload, product list, users and usage; the not-found and error states. Then replace the three old top bars with the one shell, remove styles and components that are no longer used, and run the full checks and behaviour checks from your instructions.

## Done when

- Phase 1: the three screens and the design system document exist, lint, type check, tests and build pass, and the report is in the owner's hands.
- Phase 2: every screen uses the system; no page scrolls sideways at 360 px; all text and interface parts meet AA contrast; every behaviour check passes; before and after screenshots exist for every screen at the three sizes.
