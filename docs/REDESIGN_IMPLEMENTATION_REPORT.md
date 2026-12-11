# Sky Tech Lifts: redesign implementation report

What was implemented, what was checked and how, and what is still open. Read together with `REDESIGN_STRATEGY.md` and `PAGE_BY_PAGE_REDESIGN.md`.

## 1. Summary

- 107 existing files changed, 19 added (14 message files plus their index, the filter bar, the email-sender service, action and form), 1 deleted (`src/ui/sidenav.tsx`, unused).
- New theme, flat surface hierarchy, `Page` meta slot, table toolbars, confirmation dialog.
- Every admin, field and portal detail page now has its state in the header and a single next step.
- About 600 hardcoded English strings and most `fr ? … : …` ternaries were replaced by about 1,100 new dictionary keys, each with a French text that the compiler requires.
- One security and module-boundary defect fixed (email-sender settings); live updates restored in the shell.
- No module API, domain rule, permission, scope, validation or database schema was changed, with one exception: the notifications module now owns the `emailConfig` table (registry and a new service). That move was needed to take direct database access out of a page.

## 2. Verification actually performed

| Check | Command | Result |
|---|---|---|
| Type check | `corepack pnpm exec tsc --noEmit` | Passed, no errors |
| Lint | `corepack pnpm exec eslint src` | Exit 0; 0 errors, 5 warnings, all unused imports in `src/ui/app-frame.tsx` that were already there before the redesign (see §5) |
| Unit tests | `DATABASE_URL=<placeholder> corepack pnpm test:unit` | **17 files, 149 tests passed.** The baseline had 2 failing module-boundary tests (email-sender page); both pass now |
| Production build | `DATABASE_URL=<placeholder> corepack pnpm build` | Passed; every route compiled |
| Missing translations | scratch script listing `t("…")` calls without a key | 0 missing |
| Contrast | scratch script computing WCAG ratios for the theme | Every text pair ≥ 5.5:1 |

**Not performed, and why:**

| Check | Reason |
|---|---|
| Integration tests (`test:integration`) | They need PostgreSQL. `scripts/db.mjs` needs the PostgreSQL binaries on PATH (`pg_ctl`, `psql`), which this machine does not have; the Docker daemon is installed but not running |
| End-to-end tests (`test:e2e`) | Same: the app needs a database to sign in |
| Browser checks at 360, 768, 1024 and 1440px, both themes and both languages | Same: no page past the login can render without a database. **No visual verification was done.** The layouts described in the other documents are what the code implements, not what was seen on screen |

The `daily-jobs` and `password` unit tests need `DATABASE_URL` set in the environment because `.env.test` does not exist; they pass with a placeholder value because they do not connect.

## 3. Implementation by phase

### Phase 1: foundations
- Theme rewritten (`src/themes/elev/elevTheme.ts`) and rebuilt (`elev.css`, `elev.js`) with `corepack pnpm theme:build`.
- Theme default is now "system" on server and client (`src/i18n/types.ts`, `src/app/providers.tsx`).
- i18n:
  - Message files per domain under `src/i18n/messages/`, merged in `src/i18n/messages/index.ts`.
  - Typed French maps, `labelFor` for fixed lists, `pageTitle` for page titles, `say` for action results.
  - The app name is "Sky Tech Lifts" in both languages.

### Phase 2: shared components
- `Page` gained a `meta` slot.
- `Panel` is flat, with a new `flush` prop.
- `KpiCard` is flat.
- `TableRegion` gained `toolbar` and `count`.
- New `filter-bar.tsx`. The project, task, request and elevator filters were rewritten on it.
- New `ConfirmAction`.
- `PageSkeleton` reworked.
- Localized: every form module in `src/ui`:
  - business, record, account, completion, task, report, visit, contract, stage and request forms
  - email preference and new-password fields
- Localized: every shared view: request, task, completion, report, work history, settings tabs, task table, work lists.
- `ElevatorProfileForm` was removed from `business-forms.tsx`: nothing imported it, and the elevator page uses `EditProfileForm`.

### Phase 3: shell
- `<LiveUpdates />` is rendered again in the top bar (see §4.2).
- Removed the inline-style wrapper around the top-bar actions.
- The main landmark label is translated.

### Phase 4: pages
See `PAGE_BY_PAGE_REDESIGN.md`. Every route's page title is translated (34 static `metadata` exports converted).

### Phase 5: server action messages
- About 90 result and validation messages across 13 action files now come from the dictionary:
  - customers, employees, finance, inventory, projects (2 files), settings (3 files)
  - completion, contract, maintenance, task and portal actions; authentication
- Example: "Report approved. The client has been told." now reads "Rapport approuvé. Le client a été prévenu."

## 4. Defects found and fixed

### 4.1 Email-sender settings (security and module boundaries)

**Before:**
- `src/app/admin/settings/email-sender/page.tsx` imported `prisma` and read and wrote `emailConfig` directly. This broke the rule "no Prisma in pages" and failed two tests in `tests/unit/module-boundaries.test.ts`.
- Its server action checked only `requireArea("admin")`, so any administrator, not only holders of `system.settings.manage`, could change it.
- The stored SMTP password was rendered into the page as the field's default value.
- Changes were not audited.

**After:**
- New `src/modules/notifications/sender.ts`, exported from the module:
  - `getEmailSenderSettings` never returns the password; it returns only a `hasPassword` flag.
  - `saveEmailSenderSettings` validates with zod, keeps the stored password when the field is blank, and writes an audit record without the password.
  - Both require `system.settings.manage`.
- `emailConfig` is listed under the notifications module's tables in `src/modules/registry.ts`.
- The page also returns "not found" without that permission. The action lives in `email-sender/actions.ts`; the form is a client component.

**Limitation, stated on the screen:**
- Mail delivery (`src/modules/notifications/email.ts`) uses the `SMTP_URL` and `MAIL_FROM` environment variables and has never read the stored settings, so saving them does not change how mail is sent.
- Making delivery use them would change the delivery path, which the brief excludes. The page shows a banner that says so, and whether delivery is on.

### 4.2 Live updates not mounted
- In the committed baseline, `src/ui/app-frame.tsx` imported `LiveUpdates` but never rendered it, so `/api/live` had no client on any page.
- Commit `0a67c75` ("show live updates on every page") had it in the top bar. It is rendered there again.
- Nothing in the component or the API was changed.

### 4.3 Smaller fixes
- **Customer page:**
  - The "add building" form is shown only to `customer.manage`.
  - Contact removal and customer archive are confirmed.
  - "New customer" on the list is shown only to `customer.manage`, the permission the creation page requires.
- **Inventory:** archiving a supplier is confirmed.
- **Finance:** "Mark paid" is confirmed, and the dialog says that today becomes the payment date (what `markExpensePaid` does).
- **Task table:** the assignee column was headed "Chief"; it is now "Assigned to".
- **Dates:**
  - Several admin and field pages formatted dates without the locale (always English); they now pass it.
  - The completion view used a fixed `en-GB` formatter; it now uses the locale.
- **Elevator profile form:** fixed a date-default bug (it showed a formatted date instead of a value).

## 5. Known limitations and remaining work

1. **Domain error messages are English.**
   - About 140 `refuse()` and `ValidationError` messages inside modules and domain files reach the user through `failure(error)`.
   - Localizing them needs stable error codes mapped to keys in the UI layer. That changes the modules' error contract, which the brief asks to preserve.
   - The same applies to texts that modules build, such as completion blockers (`view.blockers[0]`) and email bodies (`email.ts`).
2. **Inline bilingual texts not yet moved to keys.** These screens show correct French but still use `locale === "fr" ? … : …` instead of dictionary keys:
   - `admin/inventory/page.tsx` (empty states, movement kinds `KINDS_EN`/`KINDS_FR`)
   - `admin/tasks/page.tsx` (two column headers)
   - `portal/requests/page.tsx`, `portal/requests/new/page.tsx`, `portal/buildings/page.tsx`
   - `field/projects/page.tsx`
   - `src/modules/dashboard/attention.ts` (attention items, built in the module with a locale)
   - `src/domain/task-order.ts`
   - `src/ui/format.ts` ("Not set")

   Converting them is mechanical and should use `labelFor("movement", …)` for stock movements.
3. **Unused imports in `app-frame.tsx`.** `Button`, `Divider`, `WorkflowGuideButton`, `ThemeSwitch` and the `area` prop were already unused in the baseline. I did not remove them, because the help drawer and theme switch may have been taken out of the top bar on purpose. Decide whether to restore or delete them.
4. **No visual or end-to-end verification** (see §2). Before release, run with a database:
   - `node scripts/db.mjs start`, `corepack pnpm test:integration`, `corepack pnpm test:e2e`
   - a browser pass at 360, 768, 1024 and 1440px in light and dark, English and French
5. **Audit filter for email settings.** Saves are written with `entityType: "email_config"`. That kind is not in `AUDIT_KINDS`, so it shows under "all kinds" but cannot be filtered on its own.
6. **`docs/DESIGN_SYSTEM.md`** still describes `Section`-framed regions. Section 2 of `REDESIGN_STRATEGY.md` supersedes it on surfaces; update it when the redesign is accepted.

## 6. Deliberate deviations from the existing design guide

- Regions and table frames use a flat bordered `Card` (through `Panel` and `TableRegion`) instead of Astryx `Section`. `Section` has no corner radius and too little contrast against the new body colour.
- Shadows only on floating layers.
- Amber kept for "waiting on you".

## 7. Files

- New:
  - `src/i18n/messages/*.ts` (14 message files and `index.ts`)
  - `src/ui/filter-bar.tsx`
  - `src/modules/notifications/sender.ts`
  - `src/app/admin/settings/email-sender/actions.ts`
  - `src/app/admin/settings/email-sender/email-sender-form.tsx`
- Deleted: `src/ui/sidenav.tsx`.
- Changed: see `git status`.

During the work, the line endings of `src` were normalized to LF so that substitutions would apply. Files with no content change were then restored, so `git status` lists only real changes. Git converts LF back to CRLF on checkout (`core.autocrlf=true`).

Nothing has been committed.
