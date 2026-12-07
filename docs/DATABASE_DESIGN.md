# Database Design

> **Status (2026-12-05):** Specification sections 1–23 integrated. §4 and §9 (identity, access, cross-cutting) are implemented in `prisma/schema.prisma` and its migrations. The other sections are the design for Phases 2–6.

Database: PostgreSQL.

## 1. Conventions

- Tables: plural `snake_case`. Columns: `snake_case`.
- Primary key: `id uuid`.
- Instants: `timestamptz` (UTC). Calendar dates: `date`. Optional time of day: `time`.
- Enumerations: `text` with a `CHECK` constraint (simple to extend by migration).
- Every table has `created_at`. Mutable tables also have `updated_at`.
- No hard deletes of business records. Use `archived_at`, `ended_at`, or a terminal status.
- Foreign keys are `ON DELETE RESTRICT` unless stated.
- **Append-only** tables (marked ⛔) reject `UPDATE` and `DELETE` by trigger.

## 2. Mapping from specification §20 to final tables

| Candidate in specification | Final | Note |
|---|---|---|
| `project_assignments` | `project_assignments` | |
| `user_project_assignments` | merged into `project_assignments` | Same fact |
| `tasks`, `task_comments`, `task_attachments`, `task_status_history` | same names | |
| `project_completion_submissions`, `_photos`, `_reviews` | same names, plus `project_completion_documents`, `completion_evidence_categories` | Documents and configurable categories required by §14 |
| `employee_profiles`, `client_users`, `user_role_assignments` | same names, plus `client_user_buildings` | Authorized buildings per client user |
| `maintenance_requests`, `maintenance_request_attachments` | same names, plus `maintenance_request_messages` | Information requests, client replies, internal notes |
| `maintenance_request_status_history` | `maintenance_events` | One stream for request and intervention steps |
| `maintenance_assignments`, `maintenance_interventions` | same names | Intervention = work order; assignment = who, with history |
| `maintenance_intervention_reports`, `_photos`, `maintenance_parts_used` | same names, plus `maintenance_report_reviews` | Review history |
| `maintenance_history` | view `v_elevator_maintenance_history` | Derived, never stored |
| `maintenance_schedule_changes` | same name | |
| — | `files`, `notifications`, `audit_log`, `reference_counters`, `sessions`, `account_tokens`, `roles`, `permissions`, `role_permissions`, `system_settings` | Cross-cutting |

## 3. Relationship overview

```
customers ─┬─< buildings ─┬─< elevators
           │              └─< projects ─┬─< project_assignments >─ users
           │                            ├─< tasks ─┬─< task_comments
           │                            │          ├─< task_attachments >─ files
           │                            │          └─< task_status_history
           │                            └─< project_completion_submissions
           │                                   ├─< project_completion_photos >─ files
           │                                   ├─< project_completion_documents >─ files
           │                                   └─< project_completion_reviews
           ├─< client_users >─ users
           └─< maintenance_requests (→ building, elevator)
                   ├─< maintenance_request_attachments >─ files
                   ├─< maintenance_request_messages
                   ├─< maintenance_schedule_changes
                   ├─< maintenance_events
                   └─< maintenance_interventions (self-ref: parent)
                           ├─< maintenance_assignments >─ users
                           ├─< maintenance_intervention_photos >─ files
                           └─< maintenance_intervention_reports
                                   ├─< maintenance_parts_used
                                   └─< maintenance_report_reviews

users ─┬─ employee_profiles (1:1, internal)
       ├─ client_users (1:1, client)
       ├─< user_role_assignments >─ roles >─< permissions
       ├─< sessions
       └─< notifications
```

## 4. Identity and access

```
users
  id                    uuid PK
  email                 text UNIQUE NOT NULL      -- stored lower-case (CHECK)
  username              text UNIQUE NULL          -- stored lower-case (CHECK)
  password_hash         text NULL                 -- NULL while invited
  user_type             text  CHECK IN ('internal','client')
  status                text  CHECK IN ('invited','active','deactivated')
  must_change_password  boolean NOT NULL DEFAULT false
  failed_login_count    int NOT NULL DEFAULT 0    -- lockout after 5 failures
  locked_until          timestamptz NULL
  last_login_at         timestamptz NULL
  created_by            uuid → users NULL
  deactivated_at        timestamptz NULL
  deactivated_by        uuid → users NULL
  created_at, updated_at

sessions
  id, user_id → users, token_hash UNIQUE, expires_at, revoked_at NULL,
  ip, user_agent, created_at

account_tokens                                   -- invitations, password resets
  id, user_id → users,
  purpose      text CHECK IN ('invitation','password_reset'),
  token_hash   text UNIQUE,
  expires_at   timestamptz, used_at timestamptz NULL,
  created_by → users, created_at

roles          id, key UNIQUE, name, is_system boolean
permissions    id, key UNIQUE, description
role_permissions   role_id → roles, permission_id → permissions, PK (role_id, permission_id)

user_role_assignments
  id, user_id → users, role_id → roles,
  assigned_by → users, assigned_at,
  revoked_at NULL, revoked_by → users NULL
  UNIQUE (user_id, role_id) WHERE revoked_at IS NULL

employee_profiles                                -- one per internal user
  user_id        uuid PK → users
  employee_code  text UNIQUE
  full_name      text NOT NULL
  phone, job_title, hire_date date, qualifications text, notes text
  created_at, updated_at

client_users                                     -- one per client user
  user_id             uuid PK → users
  customer_id         uuid → customers NOT NULL
  full_name           text NOT NULL
  phone, position
  is_primary_contact  boolean DEFAULT false
  all_buildings       boolean DEFAULT true        -- false: restricted by the table below
  created_at, updated_at

client_user_buildings                            -- used only when all_buildings = false
  user_id, building_id, customer_id, PK (user_id, building_id)
  FK (user_id, customer_id) → client_users (user_id, customer_id)
  FK (building_id, customer_id) → buildings (id, customer_id)
```

Seeded roles: `super_admin`, `admin`, `project_manager`, `project_chief`, `technician`, `client`, `finance`.

Rules:

- `user_type = 'internal'` ⇔ an `employee_profiles` row exists; `'client'` ⇔ a `client_users` row exists. The account service creates both rows in one transaction.
- A client user can hold only the `client` role.
- A building in `client_user_buildings` must belong to the user's customer: the row repeats `customer_id` and both composite foreign keys must agree on it.
- Trigger `client_users_account_type`: a `client_users` row can only belong to an account whose `user_type` is `client`. The account service refuses to change the roles of such an account.
- As built in Phase 4 (migration `maintenance_requests`): `elevators` has `UNIQUE (id, building_id)` as the target of the request's composite key; trigger `maintenance_requests_keep_what_was_asked` refuses any change of the preferred date and time, the place, the author, the reference and the description; requests cannot be deleted; `maintenance_request_messages`, `maintenance_events` and `maintenance_request_attachments` are append-only. `maintenance_requests.contract_id` is added with the contracts table.
- As built in Phase 5 (migration `maintenance_contracts`): `maintenance_contracts` (reference `MC-YYYY-NNNN`, customer, `start_date`, `end_date` NULL, `terms`, `ended_at`, `ended_by`, `end_reason`, `created_by`; no `status` column: the state is computed from the dates) and `maintenance_contract_elevators`; `maintenance_requests.contract_id`. Guards: last day not before the first; ended early only with who and why; never deleted; customer and reference frozen; a covered elevator must belong to the contract's customer (trigger); a request has a contract if and only if its source is `contract`; source and contract are part of "what was asked" and frozen.
- As built (migration `read_indexes`, D-020): seven indexes for the reads the screens use.
- As built (migration `audit_project_link`): `audit_log.project_id` NULL → projects, set by the writer for changes that belong to a project and backfilled for past entries; indexes `(project_id, created_at DESC)` and `(created_at DESC)` for the activity feed.
- As built in Phase 5 (migration `maintenance_reports`): `maintenance_intervention_reports`, `maintenance_report_reviews`, `maintenance_intervention_photos`, `maintenance_parts_used` as designed. A report keeps its visit and version; once sent, its text, author and time are frozen, and only the decision moves it, once (trigger `maintenance_intervention_reports_frozen`). Parts change only on a draft. A photograph can be removed until a report shows it; sending sets `report_id`, after which the row is frozen. A version shows the photographs sent with it and with the versions before it. One review per version, append-only, on a report that waits, never by its author (trigger `maintenance_report_reviews_not_by_author`); `follow_up_intervention_id` is set exactly when the decision is "approved with follow-up". Partial unique indexes written by hand (`…_one_open_per_request`, `…_reports_one_open`, `…_reports_one_approved`) are not in the Prisma schema: remove the `DROP INDEX` lines Prisma proposes for them when generating a migration.
- As built in Phase 5 (migration `maintenance_interventions`): `maintenance_interventions`, `maintenance_assignments`, `maintenance_schedule_changes` as designed, and `maintenance_events.intervention_id`. Unique index `maintenance_interventions_one_open_per_request` allows one unfinished visit per request. A visit keeps its request and reference and cannot be deleted. An assignment row can only be ended, once (trigger `maintenance_assignments_only_end`), and never deleted. `maintenance_schedule_changes` is append-only; a `rescheduled` row needs its reason.

## 5. Core business tables (Phases 2–3)

```
customers        id, name, customer_type, phone, email, address, city, notes,
                 archived_at, created_by, created_at, updated_at

customer_contacts   id, customer_id → customers, full_name, position, phone, email, is_primary,
                    removed_at, created_at, updated_at
                    UNIQUE (customer_id) WHERE is_primary AND removed_at IS NULL   -- one main contact
                    -- built in migration `customer_contacts`; rows are never deleted (trigger)

buildings        id, customer_id → customers, name, building_type, address, city,
                 contact_name, contact_phone, archived_at, created_at, updated_at
                 UNIQUE (id, customer_id)             -- target of composite FKs

project_stages   id, key UNIQUE, label, sort_order, is_active     -- configurable lifecycle (PRJ-02)
                 seeded: initial_request, quotation, contract_signed, technical_study,
                 procurement, manufacturing, delivery, installation, testing_commissioning,
                 final_handover, maintenance

projects         id, reference UNIQUE, name, description,
                 customer_id, building_id,
                   FK (building_id, customer_id) → buildings (id, customer_id)
                 -- the project manager is a project_assignments row with role manager (no column)
                 stage_id → project_stages,           -- where the project is in its lifecycle
                 status text CHECK IN ('draft','active','on_hold',
                                       'pending_final_approval','completed','cancelled'),
                 start_date date, expected_end_date date,
                 contract_value numeric(14,3) NULL, currency text DEFAULT 'TND',
                 completed_at timestamptz NULL,       -- set by completion approval only
                 created_by → users, archived_at, created_at, updated_at

project_stage_history ⛔   id, project_id, from_stage_id, to_stage_id, actor_id, note, created_at
                 -- built in migration `project_stage_history`: from_stage_id is NULL on a project's first line;
                 -- append-only (trigger); index (project_id, created_at); `projects(stage_id)` indexed

project_milestones   id, project_id → projects, title, due_date, completed_at, sort_order

elevators        id, reference UNIQUE, serial_number,
                 building_id → buildings, project_id → projects NULL,
                 elevator_type, manufacturer, model,
                 capacity_kg int, capacity_passengers int, floors_served int, speed_mps numeric(4,2),
                 installation_date date, warranty_start date, warranty_end date,
                 specifications jsonb,                -- extensible technical details only (ELV-04)
                 status text CHECK IN ('planned','in_procurement','manufacturing','ready_for_delivery',
                                       'installation_in_progress','operational',
                                       'under_maintenance','out_of_service'),
                 created_at, updated_at
                 UNIQUE (id, building_id)

elevator_status_history ⛔  id, elevator_id, from_status, to_status, actor_id, reason, created_at

documents        id, file_id → files, category, title,
                 project_id → projects NULL, elevator_id → elevators NULL, customer_id → customers NULL,
                 uploaded_by → users, created_at     -- Module I; access follows the linked record

maintenance_contracts            id, reference, customer_id, start_date, end_date, status, terms
maintenance_contract_elevators   contract_id, elevator_id
```

Notes:

- `projects.status` is the administrative state; `stage_id` is the position in the configurable lifecycle. They are different facts. Financial totals are computed from invoices and payments, not stored on the project.
- `projects.status` cannot be set to `completed` or `pending_final_approval`, nor moved out of `pending_final_approval`, by a generic update or insert. The trigger `projects_completion_status_guard` allows it only inside the completion workflow, which announces itself with the transaction-local setting `app.completion_workflow` (set by `src/modules/projects/completion.ts`).
- On completion approval, elevators of the project in `installation_in_progress` become `operational`. The event is in the audit log (`completion.approved`); a per-elevator status history table is not built yet (P3-001).
- "Delayed" is derived: `expected_end_date < today` and status not completed or cancelled.

## 5b. Inventory and finance (Phase 6, outline)

```
suppliers            id, name, contact fields, archived_at
inventory_items      id, sku UNIQUE, name, category, unit, reorder_level, default_supplier_id
inventory_locations  id, name
stock_movements ⛔   id, item_id, location_id, movement_type ('receipt','issue','transfer','adjustment'),
                     quantity numeric(12,3), project_id NULL, intervention_id NULL,
                     purchase_order_line_id NULL, reason, actor_id, created_at
                     -- stock on hand = sum of movements; there is no editable quantity column
purchase_orders, purchase_order_lines
invoices             id, number UNIQUE, direction ('customer','supplier'), customer_id / supplier_id,
                     project_id NULL, issue_date, due_date, status, currency, total numeric(14,3)
invoice_lines        id, invoice_id, description, quantity, unit_price numeric(14,3), tax_rate
payments ⛔          id, invoice_id, paid_on, amount numeric(14,3), currency, method, reference, recorded_by
expenses             id, project_id NULL, category, amount numeric(14,3), currency, spent_on, supplier_id NULL
```

Amounts are exact decimals with three places (TND) and a currency column (decision D-013). Outstanding balance, revenue and profitability are queries over these rows. Invoice numbering and taxes wait for Q-03 in `ASSUMPTIONS.md`.

## 6. Files

```
files
  id            uuid PK
  storage_key   text UNIQUE NOT NULL            -- random; never derived from the file name
  original_name text
  mime_type     text
  size_bytes    bigint
  sha256        text
  width, height int NULL                        -- images
  captured_at   timestamptz NULL                -- from image metadata when present
  uploaded_by   uuid → users NOT NULL
  uploaded_at   timestamptz NOT NULL
```

A file row is immutable. Link tables below attach it to a business record. Authorization for a download is derived from the record it is attached to.

## 7. Project execution

```
project_assignments
  id, project_id → projects, user_id → users,
  assignment_role text CHECK IN ('chief','manager','technician'),
  assigned_by → users, assigned_at,
  ended_at NULL, ended_by → users NULL, end_reason text NULL
  UNIQUE (project_id, user_id, assignment_role) WHERE ended_at IS NULL
  INDEX (user_id) WHERE ended_at IS NULL        -- "my projects"

tasks
  id, reference UNIQUE,
  project_id → projects NOT NULL,
  elevator_id → elevators NULL,
  title NOT NULL, description,
  assignee_id → users NULL,
  created_by → users NOT NULL,
  priority text CHECK IN ('low','normal','high','urgent'),
  start_date date NULL, due_date date NULL,
  status text CHECK IN ('todo','assigned','in_progress','pending_approval',
                        'blocked','completed','rejected'),
  completion_pct smallint CHECK (completion_pct BETWEEN 0 AND 100),
  requires_approval        boolean DEFAULT true,
  required_for_completion  boolean DEFAULT false,
  created_at, updated_at
  CHECK (status = 'todo' OR assignee_id IS NOT NULL)
  CHECK (status <> 'completed' OR completion_pct = 100)
  INDEX (project_id, status), INDEX (assignee_id, status), INDEX (due_date)

task_comments ⛔
  id, task_id → tasks, author_id → users,
  kind text CHECK IN ('comment','progress_note','problem_report'),
  body text NOT NULL, created_at

task_attachments
  id, task_id → tasks, file_id → files,
  comment_id → task_comments NULL,
  uploaded_by → users, created_at

task_status_history ⛔
  id, task_id → tasks,
  action text CHECK IN ('created','assigned','reassigned','started','progress_updated',
                        'blocked','unblocked','submitted','approved','rejected',
                        'resumed','edited'),
  from_status, to_status,
  from_assignee_id → users NULL, to_assignee_id → users NULL,
  actor_id → users NOT NULL,
  note text NULL,                               -- mandatory for 'blocked' and 'rejected'
  created_at
  INDEX (task_id, created_at)

completion_evidence_categories                   -- admin-configurable
  id, key UNIQUE, label, description,
  is_required boolean, per_elevator boolean, is_active boolean, sort_order int,
  created_at, updated_at

project_completion_submissions
  id, project_id → projects,
  submission_no int NOT NULL,
  submitted_by → users NOT NULL, submitted_at NOT NULL,
  completion_date date NOT NULL,
  description text NOT NULL,
  technical_observations text NOT NULL,
  work_confirmed boolean NOT NULL CHECK (work_confirmed),
  required_categories_snapshot jsonb NOT NULL,   -- categories required at submission time
  status text CHECK IN ('pending_review','approved','rejected',
                        'more_photos_requested','corrections_requested'),
  created_at
  UNIQUE (project_id, submission_no)
  UNIQUE (project_id) WHERE status = 'pending_review'
  UNIQUE (project_id) WHERE status = 'approved'

project_completion_photos
  id, submission_id → project_completion_submissions,
  file_id → files, category_id → completion_evidence_categories,
  elevator_id → elevators NULL, caption, sort_order, created_at

project_completion_documents
  id, submission_id → project_completion_submissions, file_id → files, title, created_at

project_completion_reviews ⛔
  id, submission_id → project_completion_submissions,
  reviewer_id → users NOT NULL,
  decision text CHECK IN ('approved','rejected','more_photos_requested','corrections_requested'),
  reason text NULL, CHECK (decision = 'approved' OR reason IS NOT NULL),
  created_at
  UNIQUE (submission_id)                         -- one decision per submission
```

Rules:

- Only `status` on a submission may change, exactly once, from `pending_review` (trigger `project_completion_submissions_frozen`); a submission is never deleted. Photos and documents are append-only and are accepted only in the transaction that creates their submission (trigger `completion_evidence_at_creation`, which compares the submission row's `xmin` with the current transaction).
- A review is accepted only while its submission is `pending_review`; the service writes the review first, then closes the submission.
- Trigger on `project_completion_reviews`: `reviewer_id` ≠ the submission's `submitted_by`.
- Who approved a project and when is read from the `approved` review row. It is not copied onto `projects`.
- The same `file_id` may appear in photos of consecutive submissions (carry-over on resubmission).

## 8. Maintenance

```
maintenance_requests
  id, reference UNIQUE,
  customer_id, building_id, elevator_id,
    FK (building_id, customer_id) → buildings (id, customer_id)
    FK (elevator_id, building_id) → elevators (id, building_id)
  source text CHECK IN ('client','admin','contract'),
  submitted_by → users NOT NULL,
  category text CHECK IN ('preventive_maintenance','inspection','technical_problem',
                          'malfunction','noise_vibration','door_problem','other'),
  urgency text CHECK IN ('low','normal','high','emergency'),
  description text NOT NULL,
  preferred_date date NOT NULL,                  -- the client's wish; never updated
  preferred_time time NULL,
  status text CHECK IN ('pending_admin_review','info_requested','approved',
                        'rejected','cancelled','closed'),
  rejection_reason text NULL,
    CHECK (status <> 'rejected' OR rejection_reason IS NOT NULL),
  contract_id → maintenance_contracts NULL,
  created_at, updated_at
  INDEX (customer_id, status), INDEX (elevator_id, created_at), INDEX (status, created_at)

maintenance_request_attachments
  id, request_id → maintenance_requests, file_id → files, uploaded_by → users, created_at

maintenance_request_messages ⛔
  id, request_id → maintenance_requests, author_id → users,
  visibility text CHECK IN ('client','internal'),   -- 'internal' = admin notes
  body text NOT NULL, created_at

maintenance_interventions
  id, reference UNIQUE,
  request_id → maintenance_requests NOT NULL,       -- elevator/building/customer come from here
  parent_intervention_id → maintenance_interventions NULL,   -- follow-up visits
  scheduled_date date NOT NULL,                     -- the confirmed appointment
  scheduled_time time NULL,
  instructions text, priority text CHECK IN ('low','normal','high','urgent'),
  status text CHECK IN ('scheduled','assigned','in_progress','pending_admin_validation',
                        'correction_requested','completed','cancelled'),
  started_at timestamptz NULL, ended_at timestamptz NULL,
  created_by → users, created_at, updated_at
  INDEX (request_id), INDEX (status, scheduled_date)

maintenance_assignments
  id, intervention_id → maintenance_interventions,
  assignee_id → users NOT NULL,
  assigned_by → users NOT NULL, assigned_at,
  internal_notes text,
  ended_at NULL, ended_by → users NULL, end_reason text NULL
  UNIQUE (intervention_id) WHERE ended_at IS NULL    -- one active assignee
  INDEX (assignee_id) WHERE ended_at IS NULL         -- "my interventions"

maintenance_schedule_changes ⛔
  id, request_id → maintenance_requests,
  intervention_id → maintenance_interventions NULL,  -- NULL for a proposal before confirmation
  change_type text CHECK IN ('proposed','confirmed','rescheduled'),
  previous_date date NULL, previous_time time NULL,
  new_date date NOT NULL,  new_time time NULL,
  reason text NULL, CHECK (change_type <> 'rescheduled' OR reason IS NOT NULL),
  actor_id → users NOT NULL, created_at

maintenance_intervention_reports
  id, intervention_id → maintenance_interventions,
  version_no int NOT NULL,
  status text CHECK IN ('draft','pending_validation','approved','rejected','info_requested'),
  work_performed text, technical_findings text, recommendations text,
  completion_status text CHECK IN ('resolved','partially_resolved','follow_up_required') NULL,
  submitted_by → users NULL, submitted_at timestamptz NULL,
  created_at, updated_at
  UNIQUE (intervention_id, version_no)
  UNIQUE (intervention_id) WHERE status IN ('draft','pending_validation')
  UNIQUE (intervention_id) WHERE status = 'approved'

maintenance_report_reviews ⛔
  id, report_id → maintenance_intervention_reports,
  reviewer_id → users NOT NULL,
  decision text CHECK IN ('approved','approved_with_follow_up','rejected','info_requested'),
  reason text NULL, CHECK (decision LIKE 'approved%' OR reason IS NOT NULL),
  follow_up_intervention_id → maintenance_interventions NULL,
  created_at
  UNIQUE (report_id)

maintenance_intervention_photos
  id, intervention_id → maintenance_interventions,
  report_id → maintenance_intervention_reports NULL,   -- set when frozen into a version
  file_id → files,
  phase text CHECK IN ('before','during','after'),
  caption, client_visible boolean DEFAULT true,
  uploaded_by → users, created_at

maintenance_parts_used
  id, report_id → maintenance_intervention_reports,
  inventory_item_id uuid NULL,                         -- linked to inventory in Phase 6
  part_name text NOT NULL, part_number text,
  quantity numeric(10,2) CHECK (quantity > 0), unit text, note text, created_at

maintenance_events ⛔
  id, request_id → maintenance_requests NOT NULL,
  intervention_id → maintenance_interventions NULL,
  event_type text NOT NULL,
  actor_id → users NULL,                               -- NULL for system events
  client_visible boolean NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}',
  created_at
  INDEX (request_id, created_at)
```

`maintenance_events.event_type` values:

```
request.submitted          request.info_requested     request.info_provided
request.approved           request.rejected           request.cancelled
request.closed             date.proposed              appointment.confirmed
appointment.rescheduled    intervention.assigned      intervention.reassigned
intervention.started       report.submitted           report.approved
report.rejected            report.info_requested      follow_up.created
client.notified
```

Rules:

- A report is editable only while `draft`. On submission its text, parts and photos are frozen (trigger). A correction creates `version_no + 1` as a new draft pre-filled from the previous version.
- Trigger on `maintenance_report_reviews`: `reviewer_id` ≠ the report's `submitted_by`.
- Actual start and end of the visit live on the intervention (`started_at`, `ended_at`). The report's "date of intervention" is read from there.
- `preferred_date` has no update path. The confirmed appointment exists only as `maintenance_interventions.scheduled_date`.
- A request moves to `closed` only when it has at least one `completed` intervention and none in an open state.

### Views

```
v_elevator_maintenance_history
  one row per completed intervention:
  elevator_id, building_id, customer_id, request reference and category,
  intervention reference, scheduled_date, started_at, ended_at,
  assignee, approved report (work performed, findings, recommendations,
  completion status), validated_by, validated_at

v_maintenance_request_overview
  one row per request, for lists and filters:
  request columns + current intervention (status, scheduled_date)
  + current assignee + computed display status
```

The client-facing history query selects from `v_elevator_maintenance_history` with a customer filter and an explicit client-safe column list (no findings, no reviewer, no internal notes).

## 9. Cross-cutting

```
notifications
  id, recipient_id → users NOT NULL,
  type text NOT NULL, title text NOT NULL, body text,
  link_path text NOT NULL,
  entity_type text, entity_id uuid,
  dedupe_key text NULL,                 -- for daily deadline / overdue notices
  read_at timestamptz NULL, created_at
  UNIQUE (recipient_id, dedupe_key) WHERE dedupe_key IS NOT NULL
  INDEX (recipient_id, created_at DESC) WHERE read_at IS NULL

audit_log ⛔
  id, actor_id → users NULL, action text, entity_type text, entity_id uuid,
  changes jsonb, ip inet, user_agent text, created_at
  INDEX (entity_type, entity_id, created_at)

reference_counters
  scope text, year int, last_value int, PK (scope, year)
  -- incremented with SELECT ... FOR UPDATE inside the creating transaction

system_settings
  key text PK, value jsonb, updated_by → users, updated_at
```

Known limitation: the composite foreign keys assume a building does not change customer and an elevator does not change building (assumption A-03 in `ASSUMPTIONS.md`).

## 10. Transaction boundaries

Each line is one transaction. All listed writes succeed or none do.

| Operation | Writes |
|---|---|
| Create account | `users`, profile row, `user_role_assignments`, `account_tokens` (if invite), `audit_log` |
| Deactivate account | `users`, revoke `sessions`, `audit_log` |
| Assign / reassign project | end old `project_assignments`, insert new, `notifications`, `audit_log` |
| Create task | `reference_counters`, `tasks`, `task_status_history`, `notifications` (if assigned), `audit_log` |
| Any task transition | `tasks`, `task_status_history`, optional `task_comments` / `task_attachments`, `notifications`, `audit_log` |
| Submit completion | `project_completion_submissions`, photos, documents, `projects.status`, `notifications`, `audit_log` |
| Review completion | `project_completion_reviews`, submission `status`, `projects` (status, `completed_at`), `elevators.status` (on approval), `notifications`, `audit_log` |
| Submit maintenance request | `reference_counters`, `maintenance_requests`, attachments, `maintenance_events`, `notifications`, `audit_log` |
| Approve / reject / request info | `maintenance_requests`, optional message, `maintenance_events`, `notifications`, `audit_log` |
| Confirm appointment | `reference_counters`, `maintenance_interventions`, `maintenance_schedule_changes`, `maintenance_events`, `notifications`, `audit_log` |
| Reschedule | `maintenance_interventions.scheduled_*`, `maintenance_schedule_changes`, `maintenance_events`, `notifications`, `audit_log` |
| Assign / reassign chief | end old `maintenance_assignments`, insert new, intervention `status`, `maintenance_events`, `notifications`, `audit_log` |
| Start intervention | intervention (`status`, `started_at`), draft report, `maintenance_events`, `audit_log` |
| Submit report | report (`status`, `submitted_*`), freeze photos to the version, intervention (`status`, `ended_at`), `maintenance_events`, `notifications`, `audit_log` |
| Validate report | `maintenance_report_reviews`, report `status`, intervention `status`, request `status` (if closing), follow-up intervention (if requested), `maintenance_events`, `notifications`, `audit_log` |

Concurrent reviews of the same item are prevented by locking the submission or report row (`SELECT ... FOR UPDATE`) and by the `UNIQUE` constraint on its review.

## 11. Integrity enforced in the database

| Rule | Mechanism |
|---|---|
| One pending completion submission per project | Partial unique index |
| One approved completion per project | Partial unique index |
| One active assignee per intervention | Partial unique index |
| One active assignment per (project, user, role) | Partial unique index |
| Rejection always has a reason | `CHECK` |
| Reviewer is not the submitter | Trigger on the three review tables |
| History cannot be rewritten | `UPDATE` / `DELETE` trigger on ⛔ tables; no such grants for the application role |
| Submitted evidence and reports are frozen | Trigger |
| `completed` project status only through approval | Trigger with a transaction-local flag |
| Request, building, elevator and customer agree | Composite foreign keys |
| References are unique and gap-tolerant | Locked counter row + `UNIQUE` |

## 12. Migration order

1. Identity and access: `users`, `sessions`, `account_tokens`, `roles`, `permissions`, `role_permissions`, `user_role_assignments`, `employee_profiles`
2. Cross-cutting: `files`, `notifications`, `audit_log`, `reference_counters`, `system_settings`
3. Core business: `customers`, `customer_contacts`, `buildings`, `project_stages`, `projects`, `elevators`
4. Client accounts: `client_users`, `client_user_buildings` (depend on `customers`, `buildings`)
5. Project execution: assignments, tasks, completion tables
6. Maintenance: requests, interventions, reports, events, views
7. Seed: roles, permissions, default role-permission matrix, default evidence categories, first Super Admin

Triggers and partial indexes ship in the same migration as the tables they protect.

## 13. Business modules (2026-12-06, not covered by tests)

Migrations `20261206090000_work_history_indexes` (three indexes for the work history) and `20261206100000_business_modules`.

| Table | Module | Holds |
|---|---|---|
| `project_milestones` | projects | Title, expected date, done at and by. |
| `project_handovers` | projects | One per project: date, who received it, warranty dates, notes. |
| `after_sales_notes` | projects | Free notes after the handover, with their author. |
| `documents` | documents | A stored file filed under one project or one elevator (check `documents_linked`), with a kind. |
| `suppliers` | inventory | Name and contact; archived, never deleted. |
| `stock_locations` | inventory | Places that hold stock; "Main warehouse" is created by the migration. |
| `inventory_items` | inventory | Code (unique), name, unit, minimum to keep, usual supplier. |
| `stock_movements` | inventory | Append-only (trigger `forbid_update_delete`), quantity never zero. Kinds: purchase, allocation, intervention_use, adjustment, transfer. The quantity of an item is the sum of its movements. |
| `purchases` | inventory | Reference `PO-YYYY-NNNN`, supplier, date, total. |
| `invoices`, `invoice_lines` | finance | Reference `INV-YYYY-NNNN`, customer, optional project, status (draft, issued, cancelled), totals in `Decimal(14,3)`. |
| `payments` | finance | Amount above zero, method, date, against one invoice. |
| `expenses` | finance | Amount above zero, category, optional supplier and project, paid on. |
| `stock_levels` | inventory | Quantity per item and place, kept by the trigger `stock_movements_apply_level` (migration `20261206120000`); read by the stock list, never written by the application. |
| `email_outbox` | notifications | Emails waiting to be sent: address, subject, text, attempts, next attempt, sent at (migration `20261206110000`). `users.email_notifications` holds each person's choice. |

Money is computed in whole thousandths (`src/domain/money.ts`); the "paid" and "overdue" states of an invoice are derived from its payments, not stored.
