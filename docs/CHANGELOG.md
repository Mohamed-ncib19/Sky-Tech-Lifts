# Changelog

Newest first. Only verified changes are listed, unless an entry says "not verified".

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
