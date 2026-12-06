# Testing Strategy

> **Status (2026-12-05):** Specification sections 1–23 integrated. Implemented so far: unit and integration suites for Phase 1 and `tests/e2e/phase1-foundation.spec.ts`. Scenarios A–G are specified here and built with their phases.

## Commands

| Command | Runs |
|---|---|
| `pnpm test` | Unit + integration (integration needs `pnpm db:start`; uses database `elev_test`) |
| `pnpm test:e2e` | Browser tests in Microsoft Edge against `elev_test`, own server on port 3100 |
| `pnpm typecheck`, `pnpm lint` | Static checks |
| `pnpm shots` | Screenshots of the main screens (desktop and phone) with a demonstration company in `elev_test`, into `.shots/`. For judging a design change by eye; it asserts nothing. Run the browser tests after it: it replaces the test data. |

Method: test first. A behaviour is done when its test has been seen to fail and then to pass (specification §8, working rule 4).

## 1. Principle

A module is complete when its acceptance scenarios pass as automated tests **and** its negative authorization tests pass. A working screen is not proof.

## 2. Test levels

| Level | Tool | What it proves | Runs |
|---|---|---|---|
| Unit | Vitest | State machines, policy function, precondition checkers, reference formatting | Every commit |
| Integration | Vitest + real PostgreSQL | Services, transactions, constraints, triggers, scope filters, notifications | Every commit |
| Cost of reads | Vitest + real PostgreSQL | No read sends more SQL statements when there is more data (`query-budget`); no read goes through a whole table for lack of an index (`index-coverage`). Both use the growing world in `tests/helpers/busy-world.ts`: a new read is added to its list | Every commit |
| Authorization | Vitest + real PostgreSQL | Every entry point × every role, plus cross-tenant access | Every commit |
| End-to-end | Playwright | Scenarios A–G through the real UI, three roles in separate browser contexts | Every merge |
| Mobile | Playwright device profiles | Field and portal flows at phone size, with photo upload | Every merge |

Integration tests use a real PostgreSQL instance, never a mock: the partial indexes, triggers and composite foreign keys are part of the design and must be exercised.

## 3. What each level covers

### 3.1 Unit

- **Task state machine:** every allowed transition; every disallowed transition is refused; reason required for block and reject; percentage rules.
- **Completion preconditions:** missing required category; missing per-elevator photo; incomplete required task; unconfirmed work.
- **Request and intervention state machines:** all transitions in `ARCHITECTURE.md` §5.5; request closes only when no intervention is open.
- **Client display status:** each row of the mapping table.
- **Policy:** `can()` for each permission key against the default matrix.

### 3.2 Integration

For each workflow transaction (`DATABASE_DESIGN.md` §10):

- all expected rows are written (state, history, audit, notifications);
- a forced failure midway leaves no partial writes;
- two concurrent reviews of the same item produce exactly one decision.

Database guards, each with a test that tries to violate it directly:

| Guard | Test |
|---|---|
| Append-only tables | `UPDATE` and `DELETE` on each ⛔ table fail |
| One pending completion per project | Second pending insert fails |
| Completed status only through approval | Direct status update to `completed` fails |
| Reviewer ≠ submitter | Review insert by the submitter fails (task, completion, report) |
| Frozen submission and report | Update after submission fails |
| Rejection needs a reason | Insert without reason fails |
| One active assignee per intervention | Second active assignment fails |
| Customer / building / elevator consistency | Request with a building of another customer fails |
| `preferred_date` never changes | Reschedule leaves it untouched; history row added |

### 3.3 Authorization

Three suites.

**Role matrix.** A table of every server entry point and the permission it requires. The test iterates all seven roles over every entry point and asserts allow or deny. A startup check fails the suite if an entry point exists that is not in the table, so new endpoints cannot ship untested.

**Scope (same role, wrong record).**

| Actor | Attempt | Expected |
|---|---|---|
| Chief A | Open project assigned only to Chief B | Not found |
| Chief A | Open, update, comment on a task of that project | Not found |
| Chief A | Download a file attached to that project | Not found |
| Chief A | Open an intervention assigned to Chief B | Not found |
| Chief A | Submit completion for a project where the assignment has ended | Refused |
| Chief A | Approve own completion / own task / own report | Refused |
| Chief A | Approve a maintenance request | Refused |
| Chief A | Open admin, finance or settings pages | Refused |
| Project Manager | Manage tasks on a project they are not assigned to | Not found |
| Finance | Open technical administration | Refused |
| Admin | Open financial modules (default matrix) | Refused |

**Client isolation.** Two customers, X and Y, each with buildings, elevators, requests, interventions and files.

| Client of X attempts | Expected |
|---|---|
| List buildings, elevators, requests, history | Only X's records |
| Open a building, elevator, request of Y by id | Not found |
| Submit a request naming an elevator of Y | Refused |
| Submit a request with a building of X and an elevator of Y | Refused |
| Download a file of Y, or an internal file of X (task photo) | Not found |
| Read internal notes, review comments, technical findings on own request | Absent from the response |
| Client restricted to building 1 opens X's building 2 | Not found |
| Open any `/admin` or `/field` page or entry point | Refused |

### 3.3b Critical business logic (specification §8)

Unit and integration tests are mandatory for: project creation and updates, elevator relationships, financial calculations (exact decimals, totals, balances), inventory movements (stock equals the sum of movements), payment records, maintenance assignments.

### 3.4 Files

- Upload refused for disallowed type, oversize file, or content that does not match its declared type.
- Download without a session, or with a session lacking access to the parent record, fails.
- A signed URL stops working after its expiry.
- No stored object is reachable by a public URL.

### 3.5 Notifications

For each type in `ARCHITECTURE.md` §7: the triggering action creates exactly one notification per intended recipient, with a link that the recipient can open. Deadline and overdue jobs run twice in one day and create no duplicates. Notifications to clients contain no internal text.

## 4. Mandatory end-to-end scenarios (§22)

Each scenario is one Playwright spec. Each numbered step is a named test step with at least one assertion. Roles run in separate browser contexts.

### Scenario A — Project chief account — `e2e/scenario-a-b.spec.ts`

| # | Step | Assertion |
|---|---|---|
| 1 | Admin creates a project chief | Chief appears in the list as active or invited; profile saved |
| 2 | Chief receives account access | Invitation link (or initial password) works; password must be set or changed |
| 3 | Admin assigns a project | Assignment visible on the project; chief has a "project assigned" notification |
| 4 | Chief logs in | Lands on the field dashboard |
| 5 | Chief sees the assigned project | Project listed and opens |
| 6 | Chief cannot access unauthorized projects | Other project absent from the list; direct URL returns not found; direct server call refused |

### Scenario B — Project task execution — `e2e/scenario-a-b.spec.ts`

| # | Step | Assertion |
|---|---|---|
| 1 | Admin creates a project task | Task has a reference and status To Do |
| 2 | Admin assigns it to a chief | Status Assigned |
| 3 | Chief receives a notification | Unread notification linking to the task |
| 4 | Chief updates task progress | Status In Progress; percentage, note and photo saved |
| 5 | Chief submits completion | Status Pending Approval; admin notified |
| 6 | Admin reviews and approves | Status Completed, 100 % |
| 7 | Task history records all actions | Timeline shows created, assigned, started, progress, submitted, approved — each with actor and time; task still listed on the project |

Variant: admin rejects with a reason → Rejected → chief resumes → resubmits → approved; both rounds in the timeline.

### Scenario C — Final elevator installation submission — `e2e/scenario-c.spec.ts`

| # | Step | Assertion |
|---|---|---|
| 1 | Chief completes required installation tasks | "Submit Final Completion" is refused while a required task is open, allowed after |
| 2 | Chief uploads final installation photographs | Submission refused while a required category is empty; photos accepted per category |
| 3 | Chief submits the completion report | Submission no. 1 created |
| 4 | Project moves to Pending Final Approval | Status shown to chief and admin; chief cannot set Completed by any route |
| 5 | Admin reviews the evidence | Photos, report, task history and elevator records all visible |
| 6 | Admin approves or rejects | Rejection without a reason is refused |
| 7 | If approved, project is marked completed | Status Completed; approval date and approver shown; elevators marked operational |
| 8 | If rejected, chief can correct and resubmit | Project back to Active; chief notified with reason; submission no. 2 created |
| 9 | All historical submissions remain accessible | Submissions 1 and 2, their photos and decisions are viewable after approval |

The spec runs the reject path first, then the approve path, on the same project.

### Scenario D — Client maintenance request — `e2e/scenario-d.spec.ts`

Self-contained (needs only the seeded owner), so it can run alone: `pnpm exec playwright test tests/e2e/scenario-d.spec.ts`. The client works on a phone-sized screen. The administrator's dashboard stays open and is not reloaded: the request must appear on it through the live channel. A third test signs in a client of another customer: empty list, 404 on the request's address, no way into the administration. The same isolation is tested at service level in `tests/integration/clients.test.ts` and `tests/integration/maintenance-requests.test.ts`.

| # | Step | Assertion |
|---|---|---|
| 1 | Admin creates a client account | Account linked to the customer |
| 2 | Client logs in | Lands on the portal dashboard |
| 3 | Client selects their building | Only own buildings offered |
| 4 | Client selects an elevator | Only elevators of that building offered |
| 5 | Client selects a preferred maintenance date | Date accepted |
| 6 | Client describes the issue | Description, category, urgency, photo saved |
| 7 | Client submits the request | Confirmation screen shows reference and requested date |
| 8 | Request appears in the admin dashboard | Listed as Pending Admin Review; admin has a notification |
| 9 | Client sees the request reference and status | Listed in the portal as "Pending review"; no appointment date shown |

### Scenario E — Admin maintenance assignment — `e2e/scenario-e.spec.ts`

Built (2026-12-06), self-contained and run alone, five tests: the decision loop (question, answer, approval reach the other person's open page through the live channel; an internal note never reaches the client); the appointment confirmed for a date that differs from the client's wish, both shown apart, with a chief assigned in the same step; the chief's notification and "My interventions"; moving the appointment (reason mandatory, old date kept in the schedule history, client told); a rejection with its reason. Not covered yet: step 2, the elevator's earlier maintenance history, which needs completed visits (P5-008).

| # | Step | Assertion |
|---|---|---|
| 1 | Admin opens a maintenance request | Client, building, elevator, description, photos shown |
| 2 | Admin reviews the elevator's previous maintenance history | Earlier seeded intervention and earlier request for the same elevator shown |
| 3 | Admin approves the request | Status Approved; client notified |
| 4 | Admin confirms or changes the proposed appointment date | Appointment date differs from the preferred date; both shown separately; client notified |
| 5 | Admin assigns a project chief | Intervention Assigned with instructions and priority |
| 6 | Chief receives a notification | Unread notification linking to the intervention |
| 7 | Assignment appears in the chief's dashboard | Listed under "my interventions" with the confirmed date |

Variant: reschedule after assignment → schedule history shows old and new date with reason; preferred date unchanged; client and chief notified.

### Scenario F — Maintenance execution and closure — `tests/e2e/scenario-f.spec.ts`

Built (2026-12-06), self-contained and run alone, four tests: the chief opens the visit, starts it, adds a part and photographs before and after, and sends the report (sending without a result is refused); the administrator's open dashboard asks for the validation without a reload; the administrator returns the report with a mandatory reason, the chief sends version 2, version 1 stays visible, version 2 is approved and the request closes; the client has an unread notification and reads the work done, without the technical findings, the return reason or the chief's name. Not covered in the browser: the follow-up variant (covered by `tests/integration/maintenance-reports.test.ts`), and steps 1 and 7 as far as they concern the elevator's maintenance history (P5-008).

| # | Step | Assertion |
|---|---|---|
| 1 | Chief opens the assigned intervention | Original request, elevator data and history visible |
| 2 | Chief records work performed | Start confirmed; work, findings, parts, recommendations saved |
| 3 | Chief uploads intervention photographs | Before and after photos saved |
| 4 | Chief submits the maintenance report | Intervention Pending Admin Validation; admin notified |
| 5 | Administrator reviews the report | All report content and photos visible |
| 6 | Administrator approves or requests corrections | Correction path: chief notified, submits version 2, version 1 still viewable; then approve |
| 7 | Approved intervention is added to elevator maintenance history | Appears on the elevator profile |
| 8 | Client receives completion notification | Unread "maintenance completed" notification |
| 9 | Client can see the completed intervention in their portal | Request shown as Completed; intervention in the elevator's history; no internal notes or findings |

Variant: approve with follow-up → second intervention linked to the first; request stays open until the second is validated.

### Scenario G — Maintenance history — `tests/e2e/scenario-g.spec.ts`

Built (2026-12-06), self-contained and run alone, four tests. It doubles as the full chain D to G: with no seeded maintenance data, one request goes from the client to a validated visit, with a reassignment, a moved appointment and a returned report on the way. Then: the administrator opens the elevator's page from the request, finds the request, the visit, who did it and the work; on the request, every event with its actor, the assignment history, the schedule history and both report versions; the client reads the history of their own elevator without findings, return reason or employee names; another customer gets 404 for that elevator and that request, and an empty history on their own elevator.

| # | Step | Assertion |
|---|---|---|
| 1 | Admin opens an elevator profile | History tab present |
| 2 | Admin sees every associated request and intervention | All seeded and created items listed chronologically |
| 3 | Admin can inspect assignment history, rescheduling, reports, photographs, approvals | Timeline shows each event with actor and time; reassignment, reschedule and both report versions visible |
| 4 | Client sees only the history authorized for their own company | Client X sees X's elevator history; Y's elevator returns not found; internal fields absent |

### Full chain — `e2e/chain-d-to-g.spec.ts`

One run from client request to client-visible history, with no seeded maintenance data, to prove the scenarios connect.

### Live updates — `e2e/scenario-live.spec.ts` (decision D-017)

Two people signed in at once; neither screen is reloaded after it is opened (a marker set in the page proves it).

1. The administrator creates a task for the chief: the chief's open home shows it under "Next up", with the notification message and the unread count.
2. The chief starts the task: the administrator's open task page shows "In progress".
3. `/api/live` answers 401 without a session.

Integration (`tests/integration/live.test.ts`): an announcement leaves the database only when its transaction commits; a rollback announces nothing; a notification is announced with its recipients; a real action announces both.

## 5. Requirement coverage

| Requirements | Proven by |
|---|---|
| CHF-01..18 | Scenario A; role matrix; scope suite |
| TSK-01..14 | Scenario B; task state-machine unit tests; integration tests |
| CMP-01..16 | Scenario C; completion guards; file tests |
| CLP-01..13 | Scenario D; client isolation suite |
| MRQ-01..13 | Scenario E; integration tests on scheduling |
| MEX-01..10 | Scenario F; report versioning tests |
| MHI-01..05 | Scenario G; append-only guards |
| MNT-01 (contracts, planned inspections), MRQ-03 (related contracts) | `tests/unit/maintenance-contract.test.ts`, `tests/integration/maintenance-contracts.test.ts`, `tests/e2e/scenario-h.spec.ts` (self-contained, 4 tests) |
| CUS-01 (edit, contact persons, archive) | `tests/unit/customer.test.ts`, `tests/integration/customers.test.ts`, `tests/e2e/customers.spec.ts` (self-contained, 3 tests) |
| PRJ-02 (stage moves, history, configurable list) | `tests/integration/project-stages.test.ts`, `tests/e2e/project-stages.spec.ts` (self-contained, 3 tests) |
| Project list search and filters (P2-006) | `tests/integration/project-list.test.ts`, `tests/e2e/project-list.spec.ts` (self-contained, 1 test) |
| Activity feed (P2-019, PRJ-04 activity history) | `tests/unit/activity.test.ts`, `tests/integration/activity.test.ts`, `tests/e2e/activity.spec.ts` (self-contained, 1 test) |
| Elevators list across projects (P2-020) | `tests/integration/elevator-list.test.ts`, `tests/e2e/elevator-list.spec.ts` (self-contained, 1 test) |
| Task views and figures (P2-015, TSK-11 to TSK-13) | `tests/integration/task-views.test.ts`, `tests/e2e/task-views.spec.ts` (self-contained, 1 test) |
| RBAC-01..10 | Role matrix; scope suite; client isolation suite |
| NTF-01..06 | Notification tests; scenario steps |
| DAT-01..04, NFR-01..08 | Integration and guard tests |

## 6. Test data

- A seed builder creates named fixtures: two customers (X, Y), two buildings each, elevators, two chiefs (A, B), one user per role, one prior completed intervention per elevator.
- Each test builds what it needs through the services, not by inserting raw rows, so fixtures obey the same rules as production data. Guard tests are the exception: they write raw SQL on purpose.
- Each integration test runs in a transaction rolled back at the end, or against a schema recreated per worker.
- Photos: small generated image files; one oversize file and one wrong-type file for the refusal tests.

## 7. Gates

| Phase | Must be green |
|---|---|
| 1 | Role matrix (base), session revocation, file access |
| 2 | Scenarios A, B; scope suite for projects and tasks |
| 3 | Scenario C; completion guards |
| 4 | Scenario D; client isolation suite |
| 5 | Scenarios E, F, G; full chain; notification tests |
| 6 | Finance isolation; stock = sum of movements; invoice, payment and balance calculations exact |
| 7 | Everything above, plus row-level-security tests that repeat client isolation with the application filters deliberately removed |

## 8. Manual checks before release

- Field and portal flows on a real phone, including camera capture and upload on a mobile network.
- Review screens with 30+ photographs in one submission.
- Restore from backup into a clean environment.
