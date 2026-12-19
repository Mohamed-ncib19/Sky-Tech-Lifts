# Changelog

Newest first. Only verified changes are listed, unless an entry says "not verified".

## 2026-12-19 — Public website on phones and tablets

- Up to 1100 px the header shows the logo and a menu button (`src/app/_site/menu.tsx`) with the links, the client sign-in and the quote request. It closes on a choice, Escape or a touch elsewhere. Before, the links wrapped on phones and ran out of the page on tablets.
- Phones: full-width buttons, filters two by two, smaller titles and tighter spacing. Tablets: two cards a row, the third across the whole row.
- On touch screens, buttons, links and fields are at least 44 px high, and form text is 16 px so iPhones do not zoom in.

Checked on a production build in Edge with touch emulation, in French and English, at 320, 360, 390, 430, 600, 768, 820, 1024, 1101, 1200 and 1440 px and on a phone on its side (844 x 390): no sideways scroll, no cut content, no small target. The menu was tested by touch at 320, 390 and 768 px on the development server.
Not checked: a real phone, Safari.

## 2026-12-11 — Services, project chief at creation, hand-over to maintenance, visit calendar

- Each person works in a service: montage, maintenance or repair (`src/domain/services.ts`). A montage person may also have a trade: electrical or mechanical.
  - Migration `20261211160000_employee_services` adds `employee_profiles.service` and `employee_profiles.specialty`, with CHECK constraints (a trade only in montage). Existing chiefs get the service of their chief role. It also gives the maintenance chief role `task.execute`, which is now in its defaults too.
  - Rules, in the identity module: a chief role sets the service; a different service is refused, and so is a second chief role of another service.
  - The forms "Add a person" and "Roles and service" ask for the service of a chief or technician, and the trade of a project chief. The module keeps both optional, so existing callers and tests are unchanged.
  - The people list and the person's page show the service and trade.
- New project: the form requires the project chief, listed with their trade. `createProject` takes an optional `chiefId`, accepts only an active project chief, and names them chief in the same transaction (notification and audit). The task of the first step then goes to them.
- End of the montage: when a project reaches its last step ("maintenance"), by approval or by a manual move, the maintenance chief takes over (`ensureStepTaskIn` and `handOverProjectIn`). That is the default maintenance chief, or the only one there is.
  - The montage chief's assignment ends, with the reason recorded.
  - The maintenance chief becomes chief of the project and gets the step's task.
  - With no maintenance chief, the montage chief keeps the project.
  - The tasks module now depends on maintenance (registry).
- `/admin/calendar` ("Calendar", Service group, for people who follow maintenance) shows every maintenance and repair visit of a month on its booked day.
  - Colour and words show the kind of work.
  - Navigation: previous and next month, this month, and a kind filter.
  - Each visit links to its request.
  - On phones it is a list of days.
  - `listVisitCalendar`: the administration sees every visit; a chief or technician sees only their own.

Checked: type check; lint (0 errors, the same 8 warnings); unit tests (167, six of them new for the service rules). On a scratch copy of the demo database (dropped afterwards):
- the migration and its backfill;
- refusals of wrong service, trade and chief;
- creation with a chief, and the first step's task given to them;
- approval of step 7 handing the project and the step-8 task to the maintenance chief, who could start it;
- the hand-over not repeating;
- the calendar and its scopes.

The migration is applied to the demo database. Screenshots: the calendar at 1440 px (light) and 390 px (dark), and the people, person, add-person and new-project pages.
Not checked: submitting the forms in the browser on the demo database (nothing changed there); French on screen.

Fix, same day: after a dev-server restart, pages failed with "module factory is not available". The technician app's service worker (`public/sw.js`) is registered from `/field` and controls the whole site. It served `/_next/static` files from its cache first, so it mixed files from an older build with the running one.
- It now fetches them from the network first and uses the stored copy only when offline. Version v2 deletes the v1 caches.
- It is registered only in production builds. In development, opening `/field` removes any registered worker and its caches.

Checked in a browser: with the old worker registered by hand, signing in as the technician removed it and its caches, and the field page reloaded without errors. Type check and lint pass. Offline behaviour of a production build: not checked.

## 2026-12-11 — Public website

- `/` shows the public website from the Figma file "sky-tech" (Desktop - 2) to visitors who are not signed in. Signed-in users still go to their own area, as before.
- Sections: header (logo, anchors, "Client sign-in" → /login, "Request a quote"), hero with three figures, three service cards, safety, lift models with Passenger / Panoramic / Freight tabs, and the quote request with contact details. English and French (`src/i18n/messages/site.ts`).
- Look:
  - its own stylesheet and palette (`src/app/_site/site.module.css`) and fonts (Afacad Flux, Instrument Sans, Source Code Pro, for this page only);
  - images and icons downloaded from Figma into `public/site/`;
  - the design's icon-font symbols drawn with lucide icons;
  - stacks to one column on tablets and phones; the three hero figures stay side by side on phones.
- Motion (all of it off under "reduce motion"):
  - on load, a pair of brushed stainless landing doors (centre seam, kick plate) part over the hero photo as real lift doors do — short pause, slow start, soft stop — while the view settles and the headline rises into place;
  - service cards, section headings and the quote form rise in as they come into view (GSAP ScrollTrigger, `src/app/_site/motion.tsx`);
  - model cards settle in when a filter tab is picked;
  - the form's reply message fades in.
- The quote form works. The new `website` module (no tables, depends on notifications) checks the request, then notifies everyone who may manage customers (owner, administrators) in the application, and by email for those who chose it. The action is public: five requests per address per 15 minutes, plus a hidden field that robots fill. It is listed in `tests/unit/entry-points.test.ts`.

Checked: type check; lint (0 errors); unit tests (161). In a browser as a visitor: the page at 1440 px against the Figma render, and at 390 px; the model tabs; the form round trip (thank-you message, through the robot path, nothing stored). On a scratch copy of the demo database (dropped afterwards), the request notifies the owner and administrator only, and refuses invalid input.
Not checked: sending a real request on the demo database; email delivery; French on screen.
To confirm: the figures (99.94 %, < 45 min, 1,420+), the model data, and the contact details (Brussels address, +32 phone, projects@skytechlift.com) are the design's text, not company data.


- Each project step is carried by a step task. Migration `20261211140000_step_tasks` adds `tasks.stage_id`.
- The step task goes to the project chief. It waits unassigned when the project has no chief, and goes to the chief named later.
- The chief completes it, and the owner approves it. Only those who may move projects can approve a step: the owner and the administrators. A project manager cannot, and neither can the chief.
- The approval moves the project to the next step in the same transaction:
  - a line in the stage history ("Step approved: TSK-…") and an audit entry;
  - the next step's task, given to the chief, who is notified;
  - reaching "Début de l'entretien mensuel" opens the maintenance contract, as a move by hand does;
  - the last step's approval moves nothing.
- A step task is also opened when a project is created, when it is moved by hand, and when a chief is added.
- The project's stage table shows each step's task (reference, holder, status).
- `scripts/open-step-tasks.ts` opens the step task of open projects that have none. It was run on the demo database: TSK-2026-0012 to 0014.

Checked: type check; lint (0 errors); unit tests (161). On a scratch copy of the demo database (dropped afterwards), with the real module functions, 13 checks passed:
- the chief gets the task;
- the chief cannot approve it;
- the owner's approval moves the project to step 2 and gives step 2 to the chief, who is notified;
- a project without a chief keeps the task until a chief is named;
- the last step stays put;
- a completed project gets no step task.

In a browser (viewing only): the project page, and the chief's field home on a phone.
Not checked: integration and e2e tests (they reset the demo database); approving through the browser screen.


- Projects now go through the company's eight steps, each with a description:
  1. Signature du contrat
  2. Relevé de gaine
  3. Livraison de l'ascenseur
  4. Montage mécanique
  5. Calfeutrement des portes
  6. Montage électrique
  7. Réception provisoire
  8. Début de l'entretien mensuel
- Migration `20261211120000_project_steps`:
  - adds `project_stages.description`;
  - turns four stages into steps under their keys (`contract_signed`, `delivery`, `installation`, `testing_commissioning`, `maintenance`), so "maintenance" still opens the maintenance contract;
  - adds `shaft_survey`, `door_sealing` and `electrical_installation`;
  - switches the six other stages off. Nothing is deleted, and the history still names them.
- Each project in a switched-off stage moves to the matching step, with a stage-history line saying so:
  - initial request and quotation → step 1;
  - technical study → step 2;
  - procurement and manufacturing → step 3;
  - final handover → step 7.
- Migration `20261211121000_project_steps_order` puts the switched-off stages after the eight steps in Settings.
- The project Overview shows a "Project stages" table (No., Step with its status, Description, Date). The date is the last time the project entered the step; "… / … / …" means no date.
- Integration tests keep their own fixed list of the eleven old stages, which they reset before each file (`tests/helpers/db.ts`).

Checked: type check; lint (0 errors); unit tests (161); a dry run of the migration inside a rolled-back transaction, then applied to the demo database. In a browser (viewing only): two project pages (light and dark), Settings → Project stages, /admin and /admin/projects.
Not checked: integration and e2e tests (they reset the demo database); several e2e tests type in the old English stage names; moving a project between steps by hand.
Known, older: the stage settings buttons read "Edit {name}".


- Projects, Elevators, Maintenance, Finance and Inventory have a subtitle under their title. The active quick filter is a filled blue pill.
- Tables show a coloured tile beside each record:
  - projects: red when late, plus a new Progress column (tasks done, %);
  - elevators: by status;
  - maintenance requests: by urgency;
  - stock items: red when low.
- Finance: the four totals use the round-icon cards, and Collected shows its change on last month. The Invoices tab opens with a "Revenue overview" line (money collected per month, last 12 months) beside "Recent invoices" (latest 5).
- The project Overview tab is laid out in two columns:
  - left: "Project overview" (elevators, start, due date, contract value, task progress ring) and the stages as a checklist (done / in progress / pending), with stage history and "Move to another stage" kept;
  - right: Team (rows, with Remove kept), the latest 4 documents with "View all", and Details.
  - Other tabs keep the stage stepper.
- No data or rule changed. Documents are now also read on the Overview tab, through the documents module.

Checked: type check; lint (0 errors); unit tests (161); in a browser on the demo database (viewing only), at 1440 px: the six pages in light, and the project page, Finance and Projects in dark. Projects was also checked at 1920 px.
Not checked: the French texts on screen; phone widths for these pages.
Not done (nothing to show): building photos, the "…" row menus of the mockup.


Checked: type check; lint (0 errors); unit tests (161); in a browser on the demo database (viewing only): /admin in light and dark at 1440 px, /admin/projects and /admin/finance, the field home on a 390 px phone.
Not checked: every other page under the new card look; the French texts on screen.

### Changed
- Theme (every page): a blue-grey page ground; cards without hairline, with a soft shadow and 14 px corners; the navy rail as a gradient; the current page in the rail as a filled blue pill; the top bar on the page ground. `src/themes/elev/elevTheme.ts`, rebuilt with `pnpm theme:build`.
- The account menu (avatar and name) is in the top bar on every screen; it left the bottom of the rail.
- Overview laid out like the mockup on one screen: four headline cards (active projects, total elevators, completed projects, pending payments; others for roles that cannot see these); project progress | ongoing projects | upcoming tasks; financial overview (collected over 6 months) | needs your attention | recent activity. The maintenance pipeline, receivables by lateness, team workload, fleet health and projects by stage left the Overview; they are in the Projects, Maintenance, Finance and Fleet tabs. Stock below minimum still shows on the Overview when there is some.
- Headline cards: the icon on a solid colour disc, the figure above its label, the change as a chip in the corner, a smooth sparkline in the card's colour.
- Ongoing projects: a coloured tile, the progress bar with its percentage, where the project stands as a pill. Upcoming tasks as a timeline. Recent activity says how long ago. Greeting: "Welcome back, {name}!".
- Measured charts scale to their box before the browser measures them (no clipped first paint).
- The Overview fits one screen without scrolling (checked at 1440 × 900 and 1920 × 1080): the views (Overview, Projects, Maintenance, Finance, Fleet and team) sit beside the title; shorter headline cards (the note and the sparkline on one line); the donut's legend beside it; compact rows (ongoing projects: name, place and due date, bar; tasks: one line under the title); three items in "Needs your attention" and in recent activity, each line cut with "…" (the full text is on the page it opens); the financial chart 130 px high with its two figures beside it.
- Month charts with an even number of months no longer print the last two labels on top of each other.

### Not done (from the mockup)
- Building photos on project rows: projects have no cover photo; a coloured tile stands in.
- The "Innovation in Vertical Mobility" picture card, the logo artwork and the picture in the rail: marketing images, no such content or asset in the product.

## 2026-12-10 — Statistics dashboard with drill-down

Checked: type check; lint (0 errors); unit tests (161); in a browser, on the demo database, viewing only: each of the five tabs for 2026, the Projects tab for 2025 (empty year), no console errors; the lists opened from the charts: maintenance by kind and year, maintenance by month, elevators by type, late projects, open projects at a stage.
Not checked: the French texts on screen; dark mode and phone widths of the new tabs; clicking every single chart mark (the links were checked by opening their addresses); the integration and end-to-end tests (not run: they use the demo database).

### Added
- `/admin` has tabs: Overview (the former board), Projects, Maintenance, Finance, Fleet and team. Each tab is offered only to someone allowed to read it; Projects, Maintenance and Finance show a chosen year (this year and the four before).
- Projects: started and completed per month, projects by state, open projects by stage, elevators sold by type and by maker, the late projects and those without a chief.
- Maintenance: faults and planned visits per month (each month opens its requests), requests by kind, new requests per week over 12 weeks, the pipeline and urgency, the elevators with the most faults.
- Finance: invoiced, collected, expenses and net per month; receivables by lateness; top customers; who owes most; expenses by category; quotes by outcome; customer counts.
- Fleet and team: elevators by state, type and customer, availability, every state from order to service, team workload, team members, stock below minimum.
- Lists accept the dashboard's filters and say so in a banner with "Show all": maintenance by kind (`category`), elevators by type (`type`), projects by stage (`stage`), open only (`open=1`), late only (`late=1`).

### Changed
- Fleet figures are counted in the database (`getFleetFigures`) instead of from a list capped at 200 elevators.

## 2026-12-08 — Maintenance and repair chiefs, monthly maintenance

Checked: type check; lint (0 errors); unit tests (161, with new ones for the monthly visit day and the chief roles); the migration applied to `elev_dev` and `elev_test`, the new roles synced to both; in a browser, on a copy of the demo database (dropped afterwards, the demo data was not changed): choosing the default chiefs in Settings; moving a project to "Maintenance" (contract opened, given to the maintenance chief, December's visits created, the chief told the date, client, place and elevator with type and serial number); the chief setting the date and the technician in one step; the technician's report; the chief approving it (request closed); approving a pending request with the default chief preselected; giving an approved door repair to the repair chief, seen by that chief on a phone; another chief and a technician getting "not found" on a chief's request. The hourly job, run on the copy: it opened the contract of the project already in "Maintenance", created nothing more when run again, and created one visit per elevator for January, once.
Not checked: the French texts on screen; returning a report or planning a follow-up as a chief (same code as the administration's); the integration and end-to-end tests (not run: they use the demo database).

### Added
- Two roles, Maintenance Chief and Repair Chief, with the new permission `maintenance.lead`: lead the work given to oneself. A chief sets the date, assigns the technician, moves the appointment and approves, returns or questions the report, from the field ("My maintenance work"). The administration keeps every right to step in; deciding on requests stays with it.
- Settings › Maintenance: the default maintenance chief and repair chief, who receive new work.
- Approving a request asks for its chief: a maintenance chief for planned maintenance and inspections, a repair chief for everything else; the default is preselected, "no chief" keeps the old behaviour. An approved request can be given to another chief of the same kind; both chiefs are told.
- When a project is moved to its "Maintenance" stage, a maintenance contract is opened for its elevators from that day and given to the default maintenance chief. Every month after, each elevator of a contract that has a chief or came from a project gets an approved preventive maintenance visit (on the day of the month the contract started), sent to the chief with the date, client, place, site contact and the elevator's type, serial number, maker and model. A contract made by hand without a chief is still planned by hand. The contract page shows its chief, lets the administration change it, and links to the project.
- Reports sent on a chief's work go to that chief to approve, not to the administration.

### Changed
- The request page of the administration and the chief's request page are one screen (`src/app/_maintenance/request-screen.tsx`); it now also shows the building's address, the site contact, the elevator's maker and serial number, and the month of a monthly visit.
- The project stage move: installation stages work as before; only the move to "Maintenance" opens the contract. Should that fail, the move stands and the hourly job opens it.

### Database
- `maintenance_requests.lead_id`, `maintenance_requests.period` (one visit per contract, elevator and month), `maintenance_contracts.lead_id`, `maintenance_contracts.project_id` (one contract per project).

### Note
- On the next hourly run in production, projects already in the "Maintenance" stage (in the demo data: PRJ-2026-0004) get their contract and this month's visits. Choose the default maintenance chief first, or those visits wait for the administration in its "to plan" list.

## 2026-12-08 — Elevator prices and invoices started from the project

Checked: type check; lint (0 errors); unit tests (151); the migration applied to `elev_dev` and `elev_test`; in a browser (demo data): the project's Elevators tab with the price column and "Make an invoice", the new invoice opened from a project (customer, project and one line per elevator filled in), and prices typed into it: the total showed 62 832.000 TND for two lines of 26 400 at 19 %, as expected. Nothing was saved.
Not checked: saving an invoice made this way, entering a price through the forms; the integration test added for prices (not run: the integration tests use the demo database).

### Added
- A price before tax for each elevator (`elevators.unit_price`, never negative), entered on the new-project form, in "Add an elevator" and on the elevator's page. Shown only to people who see money (the same rule as the contract value); never to chiefs, technicians or clients.
- "Make an invoice" on the project (Elevators tab, and the invoices list of its Finance tab): a new invoice with the customer and the project chosen and one line per elevator, its type, reference, maker, model and serial number, at its price, VAT 19 % (`STANDARD_VAT_RATE`). The lines are written in the language set for customer documents. Choosing a project on a new invoice does the same. Every line can be changed, removed or added before saving; it is saved as a draft as before.

### Fixed
- The invoice and quote line editor did not recognise any price (its number patterns had lost their backslashes when it was moved into its own component on 2026-12-08), so the totals preview stayed at 0. The server's own checks were not affected.

### Limits
- An invoice has at most 30 lines: a project with more elevators fills 30 or more lines and the server refuses the invoice until lines are merged.

### Database
- `20261208170000_elevator_unit_price`.

## 2026-12-08 — Elevator types and serial numbers from the project's creation

Checked: type check; lint (0 errors); unit tests (151, including a new one that keeps the code's list, the database check and the dictionaries in step); the migration applied to `elev_dev` and `elev_test`; the database check tried in a rolled-back transaction (a known type accepted, "Passenger" refused); in a browser: the new-project form (1440 px), the admin project page, the chief's project page (390 px).
Not checked: creating a project through the form, and the assignment message (nothing was created in the demo data); the integration and end-to-end tests, updated but not run, because they use `elev_test`, the database of the demo data, and empty it.

### Added
- The kinds of elevator installed in Tunisia, as a fixed list (`src/domain/elevator-types.ts`): electric traction with or without machine room, hydraulic, goods lift (monte-charge), bed lift (monte-malade), dumbwaiter (monte-plats), panoramic, home lift, PMR platform, car lift, escalator, moving walkway, other. Labels in English and French.
- New project: one line per elevator with its type (required), serial number, manufacturer and model, all saved with the project. "Add an elevator" copies the type, maker and model of the line above.
- The person put on a project is told which elevators to install, with each one's type and serial number (in the app, and by email or WhatsApp when those are on).
- The chief's project page starts with "Elevators to install": type, reference, serial number, maker and model.
- A serial number column on the admin project page and in the elevators export.

### Changed
- The type of an elevator is chosen from the list everywhere it is entered (new project, "Add an elevator", the elevator's profile) and shown in the reader's language everywhere it is shown, including the annual report.
- "Add an elevator" on the project page now requires the type.
- The new-project form no longer asks for a number of elevators: it lists them. The module still accepts a number (used by the tests' fixtures).

### Database
- `20261208150000_elevator_type_list`: check constraint `elevators_type_known`. No elevator had a type when it was applied.

## 2026-12-08 — Quotes, PDF documents, annual report, payment reminders, WhatsApp, client signature, offline field app, dashboard look

Checked: type check; lint (0 errors; 5 warnings of unused imports in `src/ui/app-frame.tsx`, not touched here); unit tests (149, including module boundaries and entry points); migration applied to `elev_dev` and `elev_test`; in a browser (Edge, demo data): the dashboard at 1440 px light and dark and at 390 px, the new-quote form, the quotes tab, company settings, the invoice page with its reminders panel, a field visit page; the invoice, customer statement and annual report PDFs downloaded as the owner (200) and refused to a technician and to a visitor signed out (404).
Not checked: creating, sending, accepting and invoicing a quote, and the quote PDF (no quote in the demo data, none created); the signature pad (shown once a visit is started; no visit was started); offline mode and the service worker; sending of reminders and WhatsApp messages (no provider configured); a production build.

### Added
- Quotes (devis), `DEV-YYYY-NNNN`: draft, sent, accepted, declined, cancelled; "expired" when sent and past its validity date. An accepted quote makes a draft invoice with the same lines, once. Finance → Quotes, and a PDF with a "Bon pour accord" box.
- PDFs built on the server (pdf-lib): quote, invoice (with the RIB), customer statement (relevé de compte), and the annual report (Reports): income month by month, elevators sold by type and maker, elevators with faults during the year, requests by kind, customers by amount invoiced. Each part only for someone allowed to read it.
- Company profile (Settings → Company): name, tax ID, RC, address, bank and RIB, language of customer messages, quote terms. Printed on every document.
- Payment reminders: by email and WhatsApp, 3 days before the due date, then 1, 15 and 30 days after; once each (unique in the database); and "Send a reminder" on the invoice page. Listed on the invoice.
- WhatsApp notifications: queued in `whatsapp_outbox` with the notification, sent every minute; each person turns them on in Notifications. Setup in `.env.example`.
- Client signature on the visit report (drawn on the phone, frozen once the report is sent), shown on the report.
- Field app: installable on the home screen (manifest, icons), pages of `/field` readable offline, report drafts kept on the phone, actions retried when the connection returns (`experimental.useOffline`). Copies are cleared at sign-in.
- Customer tax ID.

### Changed
- `/admin` in a dashboard look: figures on coloured icon circles with the move against the previous period; a row with project progress (donut), projects under way with their progress bars, and the agenda of tasks due next; activity with the person's initials. Every block that was there is still there. The promotional picture of the reference mock-up was not added: there is no such content in the product.
- Invoices take up to 30 lines (was 5).
- `/admin` invoice page: the label "Paid" is capitalised.

### Database
- `20261208090000_quotes_reminders_whatsapp_signatures`. It also recreates three guard indexes that `20261206212309_add_email_config` dropped by mistake (one open report per visit, one approved report per visit, one open visit per request); no existing row broke them.

### Known limits
- Meta only delivers messages a business starts with an approved template.
- The stamp duty (timbre fiscal) is not added to invoice totals.
- A draft quote cannot be edited: cancel it and make another.
- `public/offline.html` uses inline CSS (it must work with no other file); the signature pad is a raw `<canvas>`.
- An action retried after a lost connection could, rarely, run twice.
- The demo file `ground-floor-doors.png` is 16 bytes, not an image: its thumbnail answers 500.
- "Most sold type" needs the elevator type filled in; the demo elevators have none.

## 2026-12-06 — Email notices, photo thumbnails, S3 storage, backups (not verified in a browser)

Checked: type check, lint, unit tests (149), a production build, the stock-level trigger in a rolled-back transaction, one backup and restore of the development database. Not checked: a real mail server, a real bucket, the screens in a browser.

### Added
- Notifications by email (P7-001): each new notification is queued in `email_outbox` in the same transaction and sent every minute by the job loop, once `SMTP_URL` and `MAIL_FROM` are set. Each person switches it off under "Email" on the Notifications page.
- Photo thumbnails (X-007): galleries load a small copy (480 px, WebP), made on first request and kept in storage; a click still opens the photo as taken.
- S3-compatible storage (P7-005): `STORAGE_DRIVER=s3` with the `S3_*` settings in `.env.example`.
- `pnpm db:backup` and `pnpm db:restore-check` (`scripts/backup.mjs`): dump, restore into a scratch database, compare the row count of every table, drop the scratch database.
- Server errors are written as one JSON line each (`onRequestError` in `src/instrumentation.ts`), with the route pattern and never the address.
- `tests/unit/entry-points.test.ts`: fails when a server action or route handler does not check the session (90 entry points today, five public on purpose).

### Changed
- The stock list reads `stock_levels`, kept by a database trigger on every movement, instead of adding up every movement ever recorded on each page view.
- Two indexes for the audit log viewer (by kind of record, by person).

### Database
- `20261206110000_email_outbox`, `20261206120000_stock_levels_audit_indexes`.

## 2026-12-06 — Remaining modules implemented (not verified)

At the user's request this work was written without automated tests and without a browser run. Checked: type check, lint, the unit tests (146), migrations applied to the development database. Not checked: the screens below in a browser, a production build, `astryx doctor`.

### Added
- Deadline notices (P2-016): the assignee is told when a task is due today or tomorrow; the people who manage tasks and the project's managers are told when it is overdue; once per task and due date. The work runs inside the application every hour (`src/jobs/daily.ts`, on in production, `DAILY_JOBS=on|off`). Verified by `tests/integration/task-reminders.test.ts` and `tests/unit/daily-jobs.test.ts`.
- Work history of an employee (P2-017): a "Work history" tab on the employee page with projects, tasks, visits and final completions. The figures are verified by `tests/integration/work-history.test.ts`; the screen is not.
- Dashboard: "Due this week", "Recent activity", money figures for people who see finance, and a low-stock panel.
- Project page: tabs Milestones, Documents, Materials, Finance and (for a completed project) Handover with after-sales notes.
- Elevator page: "Edit profile" (type, make, model, capacity, floors, speed, dates, free specifications), documents, materials used.
- Inventory (`/admin/inventory`): items, places, purchases, taking stock out for a project or a maintenance visit, count corrections, moves, suppliers. A quantity is never typed in: it is the sum of the movements.
- Finance (`/admin/finance`): customer invoices (draft, issued, payments, cancelled with a reason), expenses, and what each project leaves.
- Settings, "Roles and permissions": which role may do what; each change is written to the audit log.
- Audit log (`/admin/audit`) with filters by kind of record and by person; Search (`/admin/search`) across projects, tasks, elevators and customers; Reports (`/admin/reports`) with CSV files of the lists.
- Security headers on every answer (`next.config.ts`); a CI workflow file (`.github/workflows/ci.yml`, never run).

### Changed
- Links to stored files and to exports are no longer fetched ahead of the click.
- Two new permissions: `document.upload` (administrator, project manager, project chief) and `inventory.manage` (administrator). `pnpm db:seed` adds them to a database; it was run on the development database.
- TypeScript target is ES2020 (exact money arithmetic uses BigInt).

### Database
- `20261206090000_work_history_indexes`, `20261206100000_business_modules` (13 tables, see `DATABASE_DESIGN.md` §13).

## 2026-12-06 — Task views and figures for the administration (P2-015)

### Added
- The Tasks page has filters kept in the address: Show (open, overdue, due in the next 7 days, blocked, waiting for approval, completed), Project, Assigned to.
- A "Figures" tab: per project and per person, all tasks, completed, open, overdue and a progress bar; each count links to the tasks it counts.

### Changed
- The Tasks page no longer repeats "Waiting for approval" and "Blocked" as separate tables: they are views of the one list (the dashboard still lists what needs a decision).

### Verified
- 10 service tests (`task-views.test.ts`); in a browser, run alone: `tests/e2e/task-views.spec.ts`, 1 of 1.
- The new reads are in the statement-count and index tests.

### Not done
- No figures over time (per week or month) and no export.

## 2026-12-06 — Elevators list across projects (P2-020)

### Added
- Sidebar entry "Elevators": every elevator the person may see, with its customer, building, project and status, and a link to each.
- Filters by status and by building, kept in the address (they can be bookmarked and shared).

### Verified
- 5 service tests (`elevator-list.test.ts`); in a browser, run alone: `tests/e2e/elevator-list.spec.ts`, 1 of 1.
- The list reads are in the statement-count and index tests.

### Not done
- No paging beyond the first 200 elevators and no search by reference or serial number (header search is X-006).

## 2026-12-06 — Activity feed (P2-019)

### Added
- Each project has an "Activity" tab: what was done on the project, its team, its tasks and its elevators, newest first, with who and when.
- The dashboard has "Recent activity": the newest eight lines the person may follow, each linked to its project when it has one.
- The audit log names the project a change belongs to (`audit_log.project_id`, filled for past entries in the migration) and is indexed by project and by date.

### Verified
- 4 unit tests (`activity.test.ts`), 8 service tests (`activity.test.ts`); in a browser, run alone: `tests/e2e/activity.spec.ts`, 1 of 1.
- The feed reads are in the statement-count and index tests.

### Not done
- The feed is not shown in the field area (the chief may read it; there is no screen for it yet). No paging beyond the newest 50 lines of a project.

## 2026-12-06 — Project list: search and filters (P2-006)

### Added
- The project list has a search (project name, reference, customer) and filters by status, customer and the person who manages or leads the project. They live in the address, so a narrowed list can be bookmarked.
- The filter is always added to what the viewer may see, never in place of it.

### Verified
- 6 service tests (`project-list.test.ts`); in a browser, run alone: `tests/e2e/project-list.spec.ts`, 1 of 1.
- The filtered reads are in the statement-count and index tests.

### Not done
- The search by words reads every visible project (no text index); fine at hundreds of projects, to revisit with list paging (P7-007). The header search across projects, tasks and customers is X-006.

## 2026-12-06 — Project stages: moves, history, the list itself (P2-004)

### Added
- The project page has "Move to another stage" (with an optional note) and "Stage history": every move with who, when and why. A new project gets its first line at creation; existing projects got theirs in the migration.
- Settings, "Project stages": add a stage, rename it, move it up or down, take it out of use. Refused while a project is in the stage, and for the last stage in use.
- "Settings" in the sidebar now opens the first settings screen the person may change; the two screens are tabs.
- Tables and indexes: `project_stage_history` (append-only), index on `projects(stage_id)` (found by the index guard test).

### Verified
- 12 service tests (`project-stages.test.ts`); 485 unit and integration tests in all.
- In a browser, run alone: `tests/e2e/project-stages.spec.ts`, 3 of 3, twice in a row. One earlier run failed at the step that opens the other settings tab; it did not happen again and the cause was not established (the test server was compiling that page for the first time).

### Not done
- Milestones (P3-002).

## 2026-12-06 — Customers: edit, contact persons, archive (P2-001)

### Added
- The customer page has "Edit details", a "Contact persons" list (add, correct, remove, one main contact) and "Archive customer".
- Archiving is refused, with the reason, while the customer has an unfinished project, an open maintenance request or a running contract. An archived customer leaves the lists; nothing is deleted.
- The people of an archived customer can no longer sign in to the portal.
- Table `customer_contacts` (one main contact per customer, never deleted).

### Verified
- 3 unit tests (`customer.test.ts`), 12 service tests (`customers.test.ts`); 473 unit and integration tests in all.
- In a browser, run alone: `tests/e2e/customers.spec.ts`, 3 of 3.

### Not done
- Restoring an archived customer from the screens. Editing or archiving a building.

## 2026-12-06 — Maintenance contracts and planned inspections (Phase 5, fifth part)

### Added
- Contracts (`/admin/contracts`): a contract names a customer, the elevators it covers, its first and last day and its terms. It is recorded in two steps (customer, then elevators and dates), listed with its state (not started, active, expired, ended early) and can be ended early with a reason. It is never deleted.
- Planning a visit under a contract: the administrator chooses the elevator, the day and, if wanted, who carries it out. This creates a request that is already approved, with its appointment; the customer's portal users are told, and the visit is then carried out, reported and validated like any other.
- The request page and the elevator page show the contracts that cover the elevator (MRQ-03).
- Permission `maintenance.contract.manage` (administrators).

### Changed
- Notifications to "the client" about a visit now go to the customer's portal users when the company planned the visit itself.

### Verified
- 10 unit tests (`maintenance-contract.test.ts`) and 15 service tests (`maintenance-contracts.test.ts`), including the database guards; 458 unit and integration tests in all.
- In a browser, run alone: `tests/e2e/scenario-h.spec.ts`, 4 of 4.
- The contract reads are in the statement-count and index tests.

### Not done
- Contracts carry no price and plan nothing by themselves (Q-04). A contract cannot be edited. Clients do not see contracts.

## 2026-12-06 — Performance review for production

### Changed
- A read with related rows is now one SQL statement instead of one per related table. Across the 35 reads the screens use: 382 statements before, 84 after; the largest screen went from 65 to 10.
- The session, the person and their permissions are read in 1 statement per request instead of 2, and the password hash is no longer read.
- Seven indexes added for searches that went through a whole table (migration `20261206030000_read_indexes`). On 500,000 notifications the unread count went from 88 ms to 0.14 ms.
- A photo or document the browser already has is no longer sent again; access is still checked on every request.
- A save makes only the screens that show that kind of record re-read their data, not every open screen.

### Added
- `/api/health` for a load balancer; `DATABASE_POOL_MAX` and `DEPLOYMENT_VERSION` settings (`.env.example`).
- Two guard tests: `query-budget` (statements per read do not grow with the data) and `index-coverage` (every search has an index).

### Verified
- 433 unit and integration tests, type check, lint, production build, design-system check.
- In a browser, each run alone: the live scenario (5 of 5, now self-contained, with "a task change leaves a maintenance screen alone") and Scenario F with photographs (4 of 4).
- Timings measured on 500,000 notifications and 100,000 requests in the test database, in a transaction that was rolled back.

### Not done
- No load test. A second copy of the application cannot run yet: files are on one machine's disk (P7-005).
- Lists are not paginated (P7-007).

## 2026-12-06 — Filters of the maintenance list

### Added
- The maintenance list can be narrowed by where a request stands (waiting, approved, scheduled, assigned, completed, rejected), client, building, the person who carries out the visit, and the day it was sent. The filters live in the address, so a filtered list can be shared.

### Verified
- 413 unit and integration tests, type check, lint, production build, design-system check; Scenario G run alone, 5 of 5.

## 2026-12-06 — Maintenance history (Phase 5, fourth part)

### Added
- **Elevator page (administration):** what the elevator is and where, and everything asked and done on it, newest first. Opens from the project's elevator list and from a request ("Elevator history").
- **Elevator page (client):** their own elevators only, with their requests, statuses and the work done. Opens from "Buildings".
- **Chief:** each visit shows the earlier maintenance of that elevator: work, findings, recommendations.
- **Request page:** assignment history (who, by whom, until when) next to the schedule history.

### Verified
- Unit and integration tests (408 in total), type check, lint, production build.
- Scenario G in a real browser, run alone: 4 of 4. Scenarios E (5 of 5) and F (4 of 4) were run alone the same day.

### Not verified
- Scenarios D to G have each been run alone, never together in one run with the older files.
- The browser test files of Phases 1 to 3 and `scenario-live` have still not been run against the rebuilt screens.

## 2026-12-06 — Carrying out a visit and validating its report (Phase 5, third part)

### Added
- **Start the visit:** the assigned person confirms the start on site; the client then reads "In progress".
- **Report:** work performed, technical findings, recommendations, result, parts used, photographs before, during and after. "Save draft" keeps it; "Send report" freezes it and hands the visit to the office.
- **Validation:** "Needs you" lists reports to validate. The administrator approves, returns the report with a reason, asks a question, or approves and plans a follow-up visit.
- **Correction loop:** a returned report comes back as version 2, filled with what version 1 said; version 1 stays readable.
- **Follow-up visit:** a new visit linked to the first, with its own appointment; the request closes when the last visit is validated.
- **Client:** notified when the maintenance is completed; the request page shows the work done, parts, result, recommendations and photographs. Never the technical findings, the correction loop or who did the work.
- Tables `maintenance_intervention_reports`, `maintenance_report_reviews`, `maintenance_intervention_photos`, `maintenance_parts_used` with their guards.

### Fixed
- `tests/integration/live.test.ts` waited for a number of events and could be satisfied by late events of its own setup; it now waits for the two events it checks.

### Verified
- Unit and integration tests (399 in total), type check, lint, production build.
- Scenario F in a real browser, run alone: 4 of 4.

### Not verified
- The follow-up visit has no browser test (service tests only).
- The elevator's maintenance history (MEX-01, MEX-07) is not built yet.
- The browser test files of Phases 1 to 3 and `scenario-live` have still not been run against the rebuilt screens.

## 2026-12-06 — Appointment and assignment of a maintenance visit (Phase 5, second part)

### Added
- **Set the appointment:** on an approved request, one form confirms the date and time (the client's wish is offered as the starting value), the priority, the instructions and, optionally, who carries out the visit. This creates the visit (`INT-YYYY-NNNN`). The client is told the date.
- **Two dates, kept apart:** the request page shows "Appointment" and "Client asked for" side by side. The preferred date cannot change.
- **Assign and reassign:** a visit goes to a person who carries out maintenance; they are notified and find it under "My interventions" on their home. Giving it to someone else ends the earlier assignment, which stays on record, and tells both.
- **Move the appointment:** new date and a mandatory reason. The earlier date stays in the schedule history; the client and the assigned person are told.
- **Field area:** "My interventions" on the home page and a page per visit: when and where, what to do, what the client reported with their photos.
- **Dashboard, "Needs you":** approved requests without an appointment ("Set the appointment") and visits nobody carries out ("Assign the visit").
- **Maintenance list:** appointment date and assigned person next to each request.
- Tables `maintenance_interventions`, `maintenance_assignments`, `maintenance_schedule_changes` with their guards.

### Verified
- Unit and integration tests (370 in total), type check, lint, production build.
- Scenario E in a real browser, run alone: 5 of 5.

### Not verified
- Scenario E step 2 (the elevator's earlier maintenance history) is not built.
- The browser test files of Phases 1 to 3 and `scenario-live` have still not been run against the rebuilt screens.

## 2026-12-06 — Decisions on a maintenance request (Phase 5, first part)

### Added
- **Administration, request page:** "Next step" with one main button, "Approve request", and two forms on demand: "Ask the client a question" and "Reject" (the reason is mandatory and the client reads it). A request can still be approved or rejected while it waits for the client's answer.
- **Internal notes** on a request, for colleagues only. They are stored apart and no portal query selects them.
- **Client portal, request page:** when a question is asked, the page opens with it and one answer form; the answer returns the request to review. Approval and rejection (with the reason) are shown at the top. "Questions and answers" lists the exchange.
- **Notifications to the client** (NTF-04): request received, approved, rejected with the reason, more information needed. To the reviewers: the client answered.
- Employees' names are not shown to clients: the company appears as "Our team".

### Changed
- A submitted request now also notifies the client who sent it ("Request received"). The Phase 4 test asserted the opposite and was wrong against NTF-04.

### Verified
- Unit and integration tests (348 in total), production build, design-system check.
- Scenario E, first part, and Scenario D in a real browser, run alone: 6 of 6. Question, answer and approval reach the other person's open page without a reload.

### Not verified
- The other browser test files (Phases 1 to 3 and `scenario-live`) have still not been run against the rebuilt screens.

## 2026-12-06 — Client portal and maintenance requests (Phase 4 gate)

### Added
- **Portal accounts:** on a customer's page, "Add a portal user" creates a client account for a person of that customer, for all its buildings or a chosen list, by invitation link or initial password. A portal account keeps the client role only.
- **Client portal:** home with the client's figures, their requests and their company; "Buildings" with each building's elevators; "Requests". On a phone the navigation is a bar at the bottom.
- **Maintenance request:** building, elevator, category, urgency, description, preferred date, optional time, photos or documents. The client gets a reference (`MR-YYYY-NNNN`) and a confirmation screen at once. The preferred date is shown as a wish, never as an appointment.
- **Administration:** "Maintenance" lists every request (reference, client, place, category, dates, urgency, status) and opens each one. A new request notifies the people who review requests and is listed first under "Needs you", most urgent first.
- Tables `client_users`, `client_user_buildings`, `maintenance_requests`, `maintenance_request_attachments`, `maintenance_request_messages`, `maintenance_events` with their guards (decision D-019). New module `maintenance`.

### Verified
- Unit and integration tests, including client isolation at service level and the database guards.
- Scenario D in a real browser, run alone: 3 of 3 pass. It also shows a live update end to end: the request reaches the administrator's open dashboard without a reload.
- Screenshots of the new screens on a phone and a desktop (`pnpm shots`).

### Not verified
- The other browser test files (Phases 1 to 3 and `scenario-live`) have still not been run against the rebuilt screens.
- The administration cannot yet decide on a request (approve, reject, ask for information): Phase 5.

## 2026-12-05 — Live updates and a simpler interface

### Added
- **Live updates:** an open screen shows what other people save within about a second, with no reload. A new notification also appears as a short message with an "Open" button. A dot in the top bar shows whether the screen is live. Built into the application (server-sent events fed by the database), nothing extra to run. See D-017.
- **Dashboard, "Needs you":** everything waiting for a decision you are allowed to take, most blocking first: completions and tasks to approve, blocked tasks, tasks nobody holds, projects without a chief, late projects. Each row opens the screen where the decision is taken.
- **Dashboard, "Projects under way":** chief, share of tasks done, status and deadline of each open project.
- **Field home, "Next up":** the one task to open first, with one large button; then the rest in the order to do it; blocked and waiting tasks apart.
- **Field area on a phone:** navigation at the bottom (Today, Projects, Alerts); work listed as full-width rows instead of tables; forms rise from the bottom of the screen. New page "Projects".
- **Project page in parts:** Overview, Tasks, Team, Elevators, Final completion. The header says the status, the deadline in words and the chief, and what the project needs next (a decision on the completion, or a chief).

### Changed
- **Forms open from a button** (new task, add a person, add an elevator, change a status, update progress, report a blocker, return for correction, assign, return a completion, edit an evidence category). They close when saved and confirm with a short message.
- **Task page:** one main action with a sentence that explains it; progress as a bar; notes with photo thumbnails; history folded away.
- **Completion evidence settings:** one table with an "Edit" button per category instead of one open form per category.
- Deadlines read "Due in 3 days" or "2 days late".
- Navigation has icons; the account menu shows the person's initials.
- The field home greets by first name.

### Fixed
- A warning in the browser console when a browser extension adds attributes to the page (hydration mismatch on `<body>`).

### For developers
- `pnpm shots`: screenshots of the main screens with a demonstration company, desktop and phone (about 2 minutes), into `.shots/`.

### Verified
- 292 unit and integration tests pass: 5 for live announcements (committed change announced, rollback silent, recipients, a real action), 5 for "Needs you" and the project list figures, 6 for the order of a person's tasks and deadlines in words, and the 276 earlier ones.
- Type check and lint clean. Production build succeeds. `astryx doctor` on the build: 26 passed, 0 failed.
- Looked at as screenshots with a demonstration company (`pnpm shots`, 2 runs passed): dashboard, project parts, the "New task" dialog, task page, completion review, settings on a 1360 px screen; home, projects, project, task, the "Update progress" sheet and completion on a 390 px phone. The screenshot script signs in, opens tabs, a dialog and a bottom sheet in a real browser.

### Not verified / known gaps
- **The browser tests have not run against the new screens.** The four existing spec files were rewritten for the dialogs, tabs and field lists, and `scenario-live.spec.ts` (two people, no reload) is new. The run was stopped by the machine for lack of memory before it reported a single result. Until `pnpm test:e2e` passes, Scenarios A, B and C and the live update between two sessions are unproven on the new screens.
- Live updates were therefore checked at the database and service level only (announcements), not yet end to end in two browsers.
- `astryx doctor --built .` gives one warning: the root layout imports the stylesheet and sets the font class. Both are required there.
- Header search (specification §6) is still missing. Photo galleries still load full-size photos.
- The stage bar on the project overview shows only the current stage's name.

## 2026-12-05 — Final completion with photo evidence (Phase 3 gate)

### Added
- **Submit Final Completion (chief):** completion date, description, technical observations, photos filed by category, optional documents, and an explicit confirmation. Refused while a task marked "must be done before the project is finished" is open, while a required category has no photo, or without the confirmation. The project then shows **Pending final approval** and reviewers are notified.
- **Review (administrator):** the report, a photo gallery, the project's tasks and elevators on one page. Four decisions: approve, reject, request more photos, request corrections. Any decision other than approval needs a reason. The person who submitted cannot review.
- **On approval:** project completed, who approved and when recorded, elevators being installed go into service, chief notified. **Otherwise:** project back to active, chief notified with the reason.
- **Resubmission:** a new numbered submission, starting from the earlier text, keeping the earlier photos if wanted. Earlier submissions and their decisions stay readable and cannot be changed.
- **Settings, Completion evidence:** administrators name the photo categories and choose which are required, which ask for one photo per elevator, and which are in use.
- **Tasks:** a task can be marked "must be done before the project is finished".
- **Elevators:** an administrator changes an elevator's status on the project page.
- **Dashboard:** "Waiting for your final approval" comes first when something waits.
- **Database guards:** a project becomes pending or completed only through this workflow; a submission is frozen once created; photos only at creation; one waiting submission per project; the submitter is never the reviewer.
- New module `completions` (five tables). Rules as pure functions in `src/domain/completion.ts`.

### Changed
- Upload limit for forms raised to 100 MB; the completion form refuses more than 90 MB in total before sending.
- Browser tests wait up to 45 seconds for the first use of a page (the test server compiles on first use).
- Unit tests now run on their own (`pnpm test:unit`): one of them loaded the database client and failed without the test settings.

### Verified
- 276 unit and integration tests pass (16 for the rules, 31 for the service and the database guards, 2 for elevator status, 1 for required tasks).
- Scenario C passes in the browser: refused with an open required task, refused without the required photo, submitted, returned without and with a reason, resubmitted as no. 2 keeping photos, approved, elevator in service, both submissions still readable.
- All 32 browser tests passed in one complete run. After that run one display condition changed (a redundant sentence on the completion page); the re-run reached 31 of 32 passing when the machine ran out of memory and the run was stopped. The last test was not re-run.
- Type check and lint clean.

### Not verified / known gaps
- The new screens (completion form, review page, settings) were not looked at as screenshots: the capture was in the run that was stopped. Layout on a phone is unchecked.
- Production build and `astryx doctor` were not run after this change.
- Photos are shown at full size in the gallery (no reduced previews); a page with 20 large photos is heavy on a phone connection.
- All photos travel in one request. On a weak connection a large submission can fail and must be sent again; nothing is saved in between.
- Files stored for a submission that then fails to save stay in storage without a record (same gap as task photos; no cleanup job yet).
- Elevator status changes made by the approval are not listed per elevator; the approval itself is in the audit log.
- Which categories are mandatory is still the company's decision (Q-02): only "Finished installation" starts as required.
- Not built: photo captions in the form, per-photo choice when resubmitting, elevator profile page, milestones, documents module.

## 2026-12-05 — Project teams and tasks (Phase 2 gate)

### Added
- **Project team:** assign a chief, a manager or technicians to a project; remove them; every change is kept as history. The person is notified. A person without "view every project" now sees exactly the projects they are assigned to.
- **Tasks:** create on the project page (a title is enough), assign, start, report progress with a note and photos, report a blocker, submit, approve or return for correction with a reason, resume. Each step is recorded with who and when.
- **Rules enforced twice:** the workflow is a tested pure function (19 tests); the database also refuses a review by the assignee, a rewritten history, a completed task below 100 % and an assigned task without an assignee.
- **Field area:** personal dashboard (to start, in progress, waiting for approval, overdue; my tasks; my projects), project page without money, task page with only the actions the person may take.
- **Administration:** "Tasks" page with what waits for approval and what is blocked first.
- Photos attached to a task open only for people who may see that task.
- New module `tasks`; `projects` gained the team. The module boundary test caught the four new tables while they had no owner.

### Changed
- The project manager is an assignment with the role "manager"; the unused `projects.manager_id` column was dropped (it held no data).
- Upload limit for forms raised to 40 MB so a progress update can carry up to 5 photos.

### Verified
- 226 unit and integration tests and 26 end-to-end browser tests pass, including Scenario A and Scenario B with the rejection variant.
- Type check, lint and production build clean.

### Not verified / known gaps
- The assignment and task integration tests were written before the code, but their first run was after it; only the module-missing failure was seen beforehand. The state machine, one-step project and boundary tests were seen failing first.
- A file stored for a progress update that then fails to save stays in storage without a task (no cleanup job yet).
- Blocking a task notifies nobody; it shows on the administration "Tasks" page. The specification lists no notification for it.
- Replacing a chief in one step exists in the service but has no button yet. Task edit, comments outside progress updates, and the deadline reminder job are not built.

## 2026-12-05 — Independent modules, Astryx design, one-step project

### Changed
- **Structure (D-015):** business code moved into independent modules under `src/modules` (identity, notifications, files, customers, projects, dashboard). Each owns its tables and is used through its `index.ts`. A test and a lint rule refuse a deep import, an undeclared dependency, a circular dependency or a query on another module's table.
- **Design (D-016):** every screen rebuilt with the Astryx design system and a project theme (navy rail, blue accent, IBM Plex Sans). Phone layout: the rail becomes a drawer and tables scroll sideways.
- Sign out and "Change password" moved into the account menu in the top bar.

### Added
- **New project in one step:** the form creates the customer, the building and the planned elevators together with the project, in one transaction. An existing customer and building can still be picked.
- Project page shows the lifecycle stages with the current one marked.
- Confirmation and error messages are announced to screen readers.

### Verified
- 170 unit and integration tests (9 of them the module boundary rules) and 17 end-to-end browser tests pass.
- Type check, lint and production build clean. `astryx doctor --built .`: 0 failures, 1 warning (the root layout imports the global stylesheet and the font class, which the framework requires).
- The boundary test was seen failing on a planted violation (deep import and foreign-table query) before the change was reverted.

### Not verified / known gaps
- The redesigned screens were reviewed from screenshots at 1360 px and 390 px in Edge only.
- The stage tracker is read-only: moving a project to the next stage is not built yet (P2-004).
- Still not production-ready: no deployment, no backups, no CI.

## 2026-12-05 — Phase 2, first vertical slice

### Added
- Customers and buildings: add a customer, add its buildings, list and detail pages ("Clients & Buildings").
- Projects: create with an automatic reference (`PRJ-2026-0001`), customer, building, dates and contract value; list with stage, status and a "Delayed" marker; detail page.
- Elevators: add elevators to a project, each with its own reference (`ELV-2026-0001`) and one of the eight statuses.
- Default project lifecycle: eleven configurable stages seeded by migration.
- Dashboard: reusable KPI cards (active, delayed and completed projects, elevators, installations in progress), recent projects, delayed projects, employee counts. Every figure is counted from the database and hidden from roles without the permission.
- Permission `customer.manage`; the seed now grants a permission that is new to the catalogue to the roles whose defaults include it, without touching a customised matrix.
- Money shown from exact decimal text (`485 000.500 TND`); contract value hidden from people without project-management or finance rights.

### Verified
- 153 unit and integration tests and 15 end-to-end browser tests pass.
- Type check, lint and production build clean. The built application was started against the development database: sign-in page 200, protected page redirects to sign-in, file route 404 without a session.
- `pnpm db:seed` executed against the development database.

### Fixed
- A page whose data the viewer may not see now answers "not found" instead of an error page (employees list for non-administrators).
- Production build no longer traces the whole project because of the storage directory.

### Known gaps in this slice
- Customers: no edit, archive or contact persons yet. Projects: no edit, stage change, manager or team yet (next tasks).
- Until project assignments exist, a person without "view every project" sees only projects they manage, which today means none.

## 2026-12-05 — Phase 1 foundation

### Added
- Project scaffold: Next.js 16.5, React 19, TypeScript, Tailwind CSS 4, Prisma 7.10 on PostgreSQL 16.
- Private development database (`pnpm db:start`), migrations, seed script.
- Accounts: employee creation by initial password or one-time invitation link, forced password change, profile editing, role changes with history, activation and deactivation, credential reset (temporary password or one-time link).
- Sign-in with email or username, account lockout after five failed attempts, database-backed sessions revoked immediately on deactivation or reset.
- Seven roles, thirty permissions, default role matrix stored in the database.
- Three application areas with server-side access checks: `/admin`, `/field`, `/portal`.
- Application shell (navy sidebar, header with notifications and user menu, phone layout with bottom tabs).
- Employees module (list, add, detail) for administrators.
- In-app notifications: storage, per-permission recipients, list, mark read.
- Audit log, append-only at database level.
- Private file storage service with content-based type check and an access-checked download route.
- Reference number generator (`PRJ-2026-0001` style), safe under concurrency.
- Documentation set in `docs/`, task tracker in `TASKS.md`.

### Verified
- 131 unit and integration tests (integration against real PostgreSQL) and 9 end-to-end browser tests: all pass.
- `tsc --noEmit` and `eslint`: clean.

### Changed during the session
- Visual design moved from a draft palette to the navy and blue language of specification §6 (decision D-010).
- "People" renamed to "Employees" to match the specification's module names.
- Page caching features of the framework template disabled (decision D-007).

### Not yet done in Phase 1
- Role and permission configuration screen.
- Dashboard KPIs beyond employee counts (each KPI arrives with its module).
- Continuous integration pipeline.
- Automated enumeration of every server entry point in the authorization suite.
