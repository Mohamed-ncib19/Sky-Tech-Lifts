# Sky Tech Lifts: redesign strategy

This document sets out the principles of the redesign: the design system, the shell, and how each of the three areas (administration, field, client portal) should feel. The page-by-page decisions are in `PAGE_BY_PAGE_REDESIGN.md`. What was built, verified, and left open is in `REDESIGN_IMPLEMENTATION_REPORT.md`.

## 1. What the audit found

| Problem | Where | Effect |
|---|---|---|
| Two primary actions or several "Next step" panels on one page | project detail, maintenance request detail, task detail | The person cannot tell which action matters now |
| Status shown as a loose row of badges under the title, repeated in panels | every detail page | Noise; status read in two places |
| Filters in a separate block above the table, every field always visible | projects, tasks, elevators, maintenance | The table starts below the fold on a laptop; the filter block dominates |
| Panels nested in sections, sections without radius, shadows on in-flow cards | dashboard, project detail | No clear surface hierarchy |
| Mixed languages: about 670 English literals in forms and pages, `fr ? … : …` ternaries in 19 files, English module labels (`REQUEST_CATEGORIES`, `PAYMENT_METHODS`, `ROLES`) shown as-is | everywhere | French users saw mixed screens; nothing caught a missing French string |
| Destructive or final actions done with a single click | archive supplier, remove contact, mark expense paid | No chance to undo a mis-tap, especially on a phone |
| The building form shown to people without `customer.manage` | customer detail | A form that always fails |
| The email-sender settings page queries the database directly, checks only the area, and renders the stored SMTP password back into the HTML | settings | Security and module-boundary breach (two unit tests were failing on it) |
| The live updates component (`LiveUpdates`, decision D-017) was imported but no longer rendered | shell | Screens did not refresh when data changed |
| Theme default differed between server (dark) and client (light) | providers | Theme flash on first paint |

## 2. Design principles

1. **One page, one job.** Each detail page answers "what is this, what state is it in, what do I do next". The state goes in the header; the next action is a single panel with a single primary button.
2. **Header carries the state.** `Page` got a `meta` slot under the title: status token, urgency, due date, and the one or two facts that identify the record (customer, building, reference). Status is no longer repeated in the body.
3. **One frame per region.** A region is one flat bordered card (`Panel`). Panels are never nested. A panel that holds a table uses `flush`, so the table runs to the card edge, and only when it has rows.
4. **Elevation means floating.** Shadows are kept for dialogs, drawers, popovers and menus. In-flow cards are flat with a 1px border.
5. **Amber means "waiting on you".** Warning colour is reserved for things the viewer must act on (a returned report, a client waiting, low stock). Information uses the accent colour or neutral text.
6. **Filters live with the table.** The table frame (`TableRegion`) holds a toolbar: quick views and search always visible, detailed filters in a "More filters" collapsible that opens by itself when a detailed filter is applied. A result count (`aria-live`) sits between the toolbar and the rows.
7. **Confirm what cannot be undone.** Archive, remove and "mark paid" go through `ConfirmAction`, a small dialog that says what happens and names the result on its button.
8. **Edit beside the record.** Profile and details edits open in a drawer (`ActionDialog container="drawer"`); short forms open in a dialog, which becomes a bottom sheet on a phone.
9. **Every word through the dictionary.** No string is shown without a key. French is typed so that a missing translation is a compile error.

## 3. Design system

### 3.1 Colour tokens (`src/themes/elev/elevTheme.ts`)

| Role | Light | Dark | Use |
|---|---|---|---|
| Accent ("hoist blue") | `#1f5fd1` | `#7fa8ff` | primary buttons, links, active nav, focus |
| Accent muted | `#e7eefb` | `#1c2a45` | selected rows, active quick view |
| Text accent | `#1a53b8` | `#9dbcff` | links on surfaces |
| Text primary (ink) | `#14213d` | `#e8edf4` | body and headings |
| Text secondary | `#526071` | `#a0abba` | supporting text, labels |
| Body | `#f1f4f8` | `#0f141c` | page background |
| Surface / card | `#ffffff` | `#161d28` / `#1a2230` | panels, tables |
| Popover | `#ffffff` | `#1d2633` | menus, dialogs |
| Muted | `#e9eef4` | `#222b38` | table header, quiet fills |
| Border | `#dbe1e9` | `#ffffff1a` | card and divider lines |
| Border emphasized | `#c2cbd6` | `#3a4658` | inputs, hover |
| Warning | `#e8a317` | `#f0b93f` | "waiting on you" only; text on it is ink |
| Side navigation | ink `#14213d` | ink | the admin sidebar, with a `#ffffff14` divider |

Every text and background pair was measured with a WCAG contrast script and is at least 5.5:1 (AA needs 4.5:1). Success, error and info come from the Astryx defaults. Radius and motion tokens were kept.

### 3.2 Typography

The Astryx type scale is unchanged. Two Tailwind utilities are used as tokens: `font-condensed` for references (PRJ-…, INT-…) and `tabular-nums` for figures and table cells (flush panels set it on the whole card).

### 3.3 Spacing

The page stack uses `gap={6}`; regions inside a page use `gap={5}`; inside a panel `gap={4}`. Detail pages use a two-column grid (`minWidth: 340, max: 2`) that collapses to one column below about 720px.

### 3.4 Shared components (in `src/ui`)

| Component | Change |
|---|---|
| `Page` (`shell.tsx`) | new `meta` slot for state and facts under the title |
| `Panel` (`kpi.tsx`) | flat card, `padding 4`; `flush` for tables; never nested |
| `KpiCard` | flat (no shadow) |
| `TableRegion` (`data-table.tsx`) | card frame with optional `toolbar` and a live result `count` |
| `FilterForm`, `QuickViews` (`filter-bar.tsx`, new) | the table toolbar: quick views, always-visible search, Apply/Clear, "More filters" collapsible |
| `ConfirmAction` (`fields.tsx`, new) | the confirmation dialog for irreversible actions |
| `FormCard`, `FormSections`, `FormSection`, `FieldGrid` (`fields.tsx`, new) | form layout: a page form sits in a 960px card; fields are grouped in sections whose title and help sit left of the fields when the form is at least 672px wide (container query), stacked otherwise (dialogs, drawers, phones); short fields pair up two per row |
| `FormActions` (`fields.tsx`, new) | one footer for every form: note on the left, Cancel, then the main action; in a dialog or drawer Cancel closes it, on a page it goes back; buttons fill the width on a phone. A dialog form's submit button gets this footer automatically |
| `InvoiceForm` line editor | one column header, a row per line with its amount, lines added and removed (up to five), live subtotal, tax and total computed with the server's `computeInvoice` |
| `ActionDialog` drawer | now uses `DrawerHeader` and the drawer's own padding (was flush to the edge, with the title overlapping the first field) |
| `RequestView` | status removed from the body; next-step `children` full width; `main` and `aside` columns |
| `PageSkeleton` | loading state shaped like a page (title, meta, rows), localized label |
| `sidenav.tsx` | deleted: unused template code with inline styles |

### 3.5 Localization model

- `src/i18n/dictionaries.ts` holds the core keys; per-domain files in `src/i18n/messages/*.ts` hold the rest. Each file declares `fr: Record<keyof typeof en, string>`, so a missing French string fails `tsc`.
- `TranslationKey` covers every key; `t()` accepts only real keys.
- Fixed lists are labelled with `labelFor(group, value, locale)` (customer type, document kind, expense, payment method, report outcome, photo phase, stock movement, team role, audit kind, export, permission) and the existing `statusLabel`, `categoryLabel`, `priorityLabel` and `roleLabel`.
- Page titles: `export const generateMetadata = pageTitle("key")`.
- Server action results: `await say("toast.key", vars)`.

## 4. Shell and navigation

- The top bar holds the live-update indicator (restored), command search, preferences, notifications and, on phones, the account menu. The ad-hoc inline-style wrapper was removed.
- The main landmark is labelled through the dictionary. The skip link comes from `AppShell`.
- Theme follows the system by default on both server and client.

## 5. Role experiences

### Administration (desktop first, works down to 360px)
The "Today" page is an operations board: what needs attention, four KPIs in priority order, projects under way next to this week's due items, low stock and recent activity, then trend charts. Lists are dense tables with a toolbar. Detail pages follow the header → next step → two columns pattern.

### Field (phone first)
A visit page shows status, urgency and time in the header, then the one step that comes next (start, add photos and parts, send the report), then when and where, what to do, what the client reported and earlier maintenance. Buttons for the main step are large; secondary actions open as bottom sheets.

### Client portal (a product of its own)
Plain language, no internal codes beyond the reference, one banner that says what happens now (reviewing, appointment confirmed, in progress, done), and a single question panel when the team needs an answer. The status token in the header uses the client vocabulary (`client.*` statuses).

## 6. Responsive rules

| Width | Behaviour |
|---|---|
| 360–599 | one column; bottom navigation in field and portal; dialogs become bottom sheets; table toolbars wrap; quick views scroll |
| 600–1023 | one or two columns depending on the grid's `minWidth`; sidebar collapses |
| 1024–1439 | two-column detail pages; full sidebar |
| 1440+ | content capped at 1440px and centred |

## 7. Accessibility

- Each panel that is a region has an accessible name; tables have labels; result counts are live regions.
- Icon-only and short buttons carry a full `label` ("Archive Otis") while showing a short `shown` text ("Archive").
- Colour is never the only carrier of state: every status token has text.
- Focus, contrast and target sizes come from Astryx and the measured theme.

## 8. What the redesign does not touch

Module boundaries, domain logic, permission checks, server-side authorization, data scopes, validation, the database and the workflows are unchanged. Pages read only through module APIs. The one new service (`notifications/sender.ts`) moves existing direct database access out of a page into the module that now owns the table.
