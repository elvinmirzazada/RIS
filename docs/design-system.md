# Design system

Reference for building the next screen. Tokens live in `src/app/globals.css` under `@theme` and become Tailwind utilities (`bg-page`, `text-muted`, `border-line`, `bg-accent`, `rounded-card`). Pages never use raw hex or pixel values. Components are in `src/components/ui/`. Light theme only.

## Tokens

| Token (utility) | Value | Use |
|---|---|---|
| `page` | #f6f5f1 | warm off-white page background |
| `surface` | #fff | cards, bars, inputs |
| `sunken` | #eeede8 | hover, selected nav, image placeholders |
| `line` / `line-strong` | #e2e0d8 / #8a8f8b | card borders / input and button borders (3:1 on white) |
| `ink` / `muted` | #1b1f1c / #565c58 | text / secondary text (both AA on page and surface) |
| `accent`, `accent-hover`, `accent-soft`, `accent-ink` | #1f7a4d, #176340, #e3f3ea, #14583a | the one accent: primary button, focus ring, selected choice |
| `warning(-soft/-ink)`, `danger(-soft/-ink/-hover)`, `success-soft/-ink` | see file | alerts, badges, errors |
| `grade-a` to `grade-x` with `-ink` | A green/white, B pale green/dark green, C amber/dark brown, D red/white, X grey/white | grades; the letter is always shown |

Type: Inter (self-hosted by `next/font`), sizes `text-sm` 15 px (secondary only), `base` 16, `lg` 18, `xl` 20, `2xl` 26, `3xl` 32, `text-grade` 48. Radii: `rounded-control` 10 px, `rounded-card` 16 px, `rounded-pill`. Shadows: `shadow-card`, `shadow-raised`. Touch sizes: `min-h-touch` 44 px, `min-h-touch-lg` 56 px (operator screens). Top bar height `h-topbar`. Focus: global 3 px accent outline on `:focus-visible`. Motion: only colour transitions; reduced motion is honoured globally.

## Components (`src/components/ui/`)

- `Button`, `ButtonLink`, `buttonClass`: variants primary (one per view), secondary, quiet, destructive; sizes md (44 px) and lg (56 px, operator). `pending` and `pendingLabel` disable the button and swap its text.
- `Field`, `Input`, `Select`, `Textarea`: `Field` ties label, optional hint and an error (`role="alert"`) to the control by `htmlFor`/`id`. Give the control `aria-invalid` and `aria-describedby="<id>-error"` on error.
- `ChoiceChip`: large radio or checkbox chip (Yes/No and similar). `CheckboxRow`: visible checkbox, 44 px row.
- `Alert` (danger, warning, success, info), `Badge`, `EmptyState`.
- `GradeBadge` (small, in lists) and `GradeBlock` (big letter, meaning, merchant action). `GRADE_CLASS` for custom shapes.
- `Card`, `CardTitle`: white, thin border, 16 px radius. Use one card per topic.
- `PageHeader`: the page's only `h1`, optional description and actions (full-width on phone where it is the main action).
- `Table`, `THead`, `TBody`, `TFoot`, `Tr`, `Th`, `Td`, `Pagination`. Keep the cells in the same DOM order as the header columns and use `order-*` for the phone order.
- `DetailList`, `DetailRow`: label and value pairs (item report, saved item); stacked on a phone.
- `SectionHeading`: heading for a table or list that is not inside a card.
- `FormFeedback`: shows the result of a server action (error announced, success as status).
- `Input` and `Select` take `size="lg"` (56 px) on operator screens.
- `AppShell`: the one top bar, used by /admin, /scan and /items. Pass `nav`, `context` (merchant or company name), `email`. Layouts call `requireRole` first, then render the shell. `navAt="lg"` moves the links into the Menu button below 1024 px (the admin area has six links).
- `src/app/not-found.tsx` and `src/app/error.tsx` are the not-found and error pages; they render inside the area's shell.

## Breakpoints

Tailwind defaults. Phone is the base style. `sm` 640, `md` 768 (top-bar navigation, two-column check screen), `lg` 1024 (tables as tables), `xl` 1280. Content max width `max-w-page` (80 rem).

## Rules for small screens

- Tables: below `lg` every row is a card. Keep the title and grade on the first line, short facts (size, colour, dates, codes) as a wrapping "Label: value" line, the long text last. Empty values are hidden on the card. Use `order-*` on cells to place them; the header row stays for screen readers.
- Navigation: from `md` up, links sit in the top bar. Below, a "Menu" button (44 px) opens a panel with the links, email and Sign out; it closes on navigation and Escape.
- Forms: one column, controls full width, 44 px or more. The main action sits at the bottom of the screen on operator flows (sticky bar) and is full width on phones.
- Detail that is secondary (product specifications on the check screen) goes behind a disclosure on phones and is shown in full from `md`.
- No page scrolls sideways at 360 px.

- List plus create form (admin): the table on the left and a `Card` with the create form on the right from `xl`; stacked below.
- Operator bars: the result and photos pages use a fixed bottom bar (`z-20`) and reserve space with bottom padding larger than the bar; `html` has `scroll-padding-bottom` so focused fields are never hidden under a bar.
