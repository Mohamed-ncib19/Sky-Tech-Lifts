# Assumptions and open questions

Requirements fall into three groups:

- **Confirmed** — written in the specification. Listed in `REQUIREMENTS.md`.
- **Assumed** — not specified; we chose a default and continue. Listed here with the impact of being wrong.
- **Pending** — needs an answer from the company. Listed here with what it blocks.

No business rule is invented silently. Each assumption below is a default that can be changed.

## Assumed (work continues)

| ID | Assumption | Why | If wrong |
|---|---|---|---|
| A-01 | The company may manufacture, buy-and-install, or both. Project stages are configurable; "Manufacturing" and "Procurement" are optional stages. | Specification §1 says the model is unconfirmed. | Only stage configuration changes. |
| A-02 | A project belongs to one customer and one building. | Simplest model that fits "one building can have multiple projects". | A project spanning several buildings needs a link table. |
| A-03 | A building has one owning customer, and an elevator stays in its building. | Needed for strict client data isolation. | Ownership transfer needs a dated ownership table. |
| A-04 | Interface language is English; dates shown as day-month-year; time zone Africa/Tunis. | Specification is in English; currency is TND. | Translation layer and locale setting to add. |
| A-05 | Default currency TND with 3 decimals; one currency per document. | Specification §2G. | Multi-currency reporting needs exchange rates. |
| A-06 | Password policy: at least 10 characters; lockout after 5 failed attempts for 15 minutes; sessions last 7 days. | No policy given. | Constants in `src/modules/identity/auth.ts` and `accounts.ts`. |
| A-07 | Invitation and reset links are shown to the administrator to pass on. No email is sent yet. | Email delivery is an extension (§21). | Add the delivery worker (Phase 7). |
| A-08 | Clients reply to a proposed date in the request's message thread; there is no formal accept/decline button. | §16 lists "propose another date" but no client response step. | Add an acceptance step to the request workflow. |
| A-09 | Completed tasks marked "requires approval" are reviewed by an admin or the project's manager, never by the assignee. | §13 step 8–10, §12 "cannot approve own work". | Rule lives in one policy function. |
| A-10 | Allowed uploads: JPEG, PNG, WebP, PDF, up to 15 MB each. | Photos and documents are the stated uses. | Extend the allow-list in `files.ts`. |
| A-11 | Technicians execute tasks and interventions but do not submit final project completion. | §19 gives that duty to the Project Chief. | One permission in the default matrix. |
| A-12 | Admin has no finance access by default and Finance has no technical administration; Super Admin has both. | §19 "Finance: no automatic access to unrelated technical administration". | Editable in the role matrix. |
| A-13 | The working product name is "Elevator Operations". | No name given. | One constant: `src/ui/app-name.ts`. |
| A-14 | The "dashboard visual reference" mentioned in §6 is not available in this project's files or conversation; the written description in §6 is used instead. | No image was provided. | Adjust styling once the reference is supplied. |
| A-15 | Reassigning a task to the person who already has it is refused. | It would notify them again and add a meaningless history line. | One check in the task state machine. |
| A-16 | A photo alone counts as a progress update on a task (its note reads "Photo added"). | §13 lists photos as a way to report progress. | Require a note in the progress schema. |
| A-17 | Reporting a blocker on a task notifies nobody; it shows first on the administration "Tasks" page. | The specification lists no notification for it. | Add a notification in `blockTask`. |
| A-18 | A task's due date cannot be before its start date. | Otherwise the task is late before it starts. | One rule in the task schema. |
| A-19 | A final completion always needs at least one photo, whatever the categories say. | CMP-04: photographic evidence is mandatory. | One rule in `src/domain/completion.ts`. |
| A-20 | A "one photo for each elevator" category asks for a single photo when the project has no elevator recorded. | Otherwise the requirement would vanish silently. | Same file. |
| A-21 | Evidence categories start as the five examples of the specification; only "Finished installation" is required. See Q-02. | Fewest mandatory photos that still satisfy CMP-04; the rest is the company's choice. | Tick "Required" in Settings, Completion evidence. |
| A-22 | On a resubmission the chief keeps all photos of the returned submission or none, then adds new ones. | Simplest form that covers "more photos requested" and "wrong photos". Kept photos are the same stored files. | Per-photo selection in the form. |
| A-23 | A project enters "pending final approval" or "completed", and leaves "pending final approval", only through the completion workflow; the database refuses anything else. | CMP-01. Leaving "pending" otherwise would orphan the waiting submission. | Cancelling during review needs a workflow step. |
| A-24 | An elevator's status is changed by people who may edit projects. Approving the completion moves the ones in "installation in progress" to "operational"; other statuses are left as they are. | CMP-11 "elevator installation status updated". | `completeProjectIn`. |
| A-25 | A client user with no chosen building sees every building of their customer, including buildings added later. A chosen list never grows by itself. | "Linked to that customer's authorized buildings" (CLP-02) with the simplest default. | Phase 4 |
| A-26 | A maintenance request carries at most 10 files, each within the general file limits (15 MB; JPEG, PNG, WebP, PDF). | A technical limit; the specification names none. | Phase 4 |
| A-27 | The preferred date must be today or later. Days are calendar days in UTC, as everywhere else. | A past date can only be a mistake. | Phase 4 |
| A-28 | Maintenance requests are numbered `MR-YYYY-NNNN`. | Same pattern as projects and elevators. | Phase 4 |
| A-29 | "Installed elevators" on the client dashboard counts elevators that are operational, under maintenance or out of service. Appointments, completed interventions and maintenance history appear on it with Phase 5 and 6. | Those figures need interventions, which do not exist yet. | Phase 4 |
| A-30 | A maintenance request can be made for any registered elevator of the client, whatever its status. | The specification does not restrict it. | Phase 4 |
| A-31 | What the client is told about a request (received, approved, rejected, question) goes to the person who submitted it, not to every portal user of the customer. | NTF-04 names "the client"; one recipient avoids telling people who do not follow the request. | Phase 5 |
| A-32 | A request can be approved or rejected while it waits for the client's answer. A second question cannot be sent before the first is answered. | The client may answer by phone; the administration must not be stuck. | Phase 5 |
| A-33 | The client is not shown employees' names: steps and messages from the company appear as "Our team". | CLP-05: a client cannot see employee records. | Phase 5 |
| A-34 | A request has one open visit at a time. A visit can be given to someone else, and its date moved, until it starts. | Simplest rule that keeps one clear appointment; follow-up visits come after the first is validated. | Phase 5 |
| A-35 | A visit can be assigned to any active employee whose role carries out maintenance (project chief or technician). | MRQ-09 names the project chief; the technician role holds the same right in the role matrix. | Phase 5 |
| A-36 | An appointment is confirmed for today or a later day. Visits are numbered `INT-YYYY-NNNN`. | A past appointment can only be a mistake; same numbering pattern as elsewhere. | Phase 5 |
| A-37 | The client is told the appointment and each change of date with its reason, but not who carries out the visit. | CLP-05; NTF-04 lists appointment confirmed and rescheduled only. | Phase 5 |
| A-39 | A visit is started and reported by the person it is assigned to, nobody else. The start time is recorded when they press "Start the visit"; the end time is what they type, or the moment the report is sent. | MEX-02, MEX-03; one accountable person per visit. | Phase 5 |
| A-40 | A report needs the work performed, a result (solved, partly solved, another visit needed) and an end time before it can be sent. Findings, recommendations, parts and photographs are optional. | MEX-04 lists the content; the specification does not say which parts are mandatory. | Phase 5 |
| A-41 | "Reject the report" and "request additional information" (MEX-06) both return the report to its author, who sends a new version; they differ only in how the decision is recorded. | Same pattern as project completion. | Phase 5 |
| A-42 | A follow-up visit gets its date from the administrator who approves the report, keeps the priority of the first visit, starts unassigned, and the request closes when the last visit is validated. | MEX-08 says "a new follow-up intervention linked to the original" and nothing about scheduling. | Phase 5 |
| A-43 | The client reads of a completed visit: work performed, parts, result, recommendations and photographs. Not the technical findings, not who did or validated the work, not the correction loop (it all reads "In progress"). | CLP-05; Scenario F step 9 "no internal notes or findings". | Phase 5 |
| A-44 | A maintenance contract names one customer, at least one of that customer's elevators, a first day, an optional last day and its terms as free text. It carries no price. | MNT-01 names contracts without describing them; pricing is an open question (Q-04). | Phase 5 |
| A-45 | Several contracts may cover the same elevator at the same time. | The specification sets no rule; none was invented. | Phase 5 |
| A-46 | A visit the company plans itself under a contract ("scheduled inspection") is a maintenance request with source `contract`, approved from the start, whose planned day is its appointment. It is then carried out, reported and validated like any visit. Nothing is planned automatically: each visit is planned by a person. | MNT-01 "scheduled inspections"; whether contracts generate visits by themselves is open (Q-04). | Phase 5 |
| A-47 | For a visit the company planned, the customer's active portal users who may see that building are told (planned, moved, completed). The employee who planned it is not named to the client. | NTF-04 names "the client"; here no client sent the request. | Phase 5 |
| A-48 | Contracts are seen by the administration only; the portal does not list them. The elevators and the dates of a contract cannot be changed after it is recorded; it can be ended early with a reason. | Not specified. Not built: editing a contract, showing contracts to the client. | Phase 5 |
| A-49 | A contact person of a customer has a name and, optionally, a role, a phone and an email. One contact per customer can be marked the main contact; marking another moves the mark. A contact is not a portal account. A removed contact leaves the list and stays in the database. | CUS-01 names "contact persons" without describing them. | Phase 2 |
| A-50 | A customer can be archived only when it has no project that is not completed or cancelled, no maintenance request that is still open, and no maintenance contract that is still running. | Not specified. Archiving takes the customer out of the lists; work in progress must not disappear with it. | Phase 2 |
| A-51 | The portal accounts of an archived customer can no longer sign in, and their open sessions stop working. The accounts themselves are not changed. | Not specified. A customer the company no longer works for should not keep sending requests. | Phase 2 |
| A-52 | Editing a customer replaces its details with what the form holds; the audit entry records each changed field with its old and new value. An archived customer cannot be restored from the screens (not built). | Not specified. | Phase 2 |
| A-53 | A project is moved from one stage to another by people who may edit projects (permission `project.create`). Any stage in use may be chosen, earlier ones too; the stage is independent of the project's status. Every move is kept with who, when and an optional note. | PRJ-02 says the lifecycle is configurable; it does not say who moves a project or in which direction. | Phase 2 |
| A-54 | The list of stages is changed by people who manage the system settings (permission `system.settings.manage`, the Super Admin by default): add, rename, reorder, take out of use. A stage is never deleted, cannot be taken out of use while a project is in it, and one stage always stays in use. | PRJ-02 "configurable". | Phase 2 |
| A-55 | The activity feed is read from the audit log. A project's feed holds what was done on the project, its team, its stages, its tasks, its elevators and its final completion. The dashboard feed adds, for each person, the kinds of record their rights cover (customers, maintenance, accounts, settings); a person with no project and no such right sees nothing. Maintenance work does not appear in a project's feed. | P2-019 "within the viewer's scope"; the specification does not list what the feed holds. | Phase 2 |
| A-56 | The elevator list shows an employee the elevators they may already open one by one: all of them for people who follow every project or all maintenance, otherwise those of their own projects. It shows at most 200 rows, by reference; the filters (status, building) narrow it. The building filter offers only buildings that have an elevator the person may see. | P2-020 "Filter by status and building"; the specification sets no scope or page size for this list. | Phase 2 |
| A-57 | In the task views, "upcoming deadlines" means tasks not completed whose due date is from today to seven days ahead; "overdue" means not completed and past the due date. "By chief" is read as "by the person the task is assigned to" (tasks are assigned to people, most often chiefs); tasks nobody holds are counted on a line of their own. The list shows at most 300 tasks. | TSK-12 and TSK-13 name the views and the figures but not their limits. | Phase 2 |
| A-38 | "Propose another date" (MRQ-07) is covered for now by confirming a date that differs from the client's wish; a separate proposal the client accepts or declines is not built. | The specification does not say how the client answers a proposal (see Q-09). | Phase 5 |

## Pending (needs the company)

| ID | Question | Blocks |
|---|---|---|
| Q-01 | Does the company manufacture, buy and install, or both? | Default stage list and elevator status flow (not the build). |
| Q-02 | Which evidence categories are mandatory for final completion (cabin, landing doors, control panel, machine room, …)? | Seed values only; admins can configure them. |
| Q-03 | Invoice numbering rules, tax rates (VAT, stamp duty), and legal invoice layout. | Phase 6 finance. |
| Q-04 | Are maintenance contracts priced per elevator, per visit, or flat? Do contracts generate scheduled visits automatically? | Phase 5–6 contract features. |
| Q-05 | Should clients see parts replaced and photos in their history, or a summary only? | Client history view (default: work performed, recommendations, parts, client-visible photos). |
| Q-06 | Required interface languages (French, Arabic)? | Translation work. |
| Q-07 | Where will the system be hosted, and where should files be stored in production? | Phase 7 deployment. |
| Q-08 | Company name, logo and brand colours. | Final branding. |
| Q-10 | Should the client see the recommendations and every photograph of a visit, or should the administrator choose what is shown? | Today all are shown once the report is approved; the photo table already has a "shown to client" switch with no screen yet. |
| Q-09 | When the company proposes another date, must the client accept it before it is confirmed, or is the client only informed? | MRQ-07; today the company confirms directly and the client is informed. |
