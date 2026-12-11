# Sky Tech Lifts: page-by-page redesign

For each route: its purpose, the layout after the redesign, and what changed. Status values: **Redesigned** (layout and wording reworked), **Localized** (all strings through the dictionary; layout kept or lightly adjusted), **Partly localized** (works in both languages, but some strings are still inline `fr ? … : …` ternaries rather than dictionary keys; listed in the implementation report).

Shared changes that apply to every page: translated page title (`pageTitle`), state in the `Page` header `meta` slot, flat panels, `TableRegion` toolbars for lists, and confirmation for irreversible actions.

## Authentication

| Route | Purpose | Layout | Status |
|---|---|---|---|
| `/login` | Sign in | Auth frame, single form | Localized (title, rate-limit message) |
| `/change-password` | Forced or voluntary password change | Auth frame | Localized (title, "passwords differ" message) |
| `/invite/[token]` | Set the first password from an invitation | Auth frame, title, intro, one button | Localized (was English) |
| `/reset/[token]` | Choose a new password from a reset link | Auth frame, now with an intro saying the old password stops working | Localized (was English) |
| `/no-access` | Account without a role | Message | Unchanged (already localized) |

## Administration

| Route | Purpose | Layout after redesign | Status |
|---|---|---|---|
| `/admin` (Today) | Daily operations board | Greeting as title, date as subtitle, "New project" primary. (1) Four headline figures, each linking to its list: active projects with an on-schedule meter, open maintenance requests with a 12-week intake sparkline, fleet availability with a meter, receivables with a 12-month collection sparkline (low stock and people fill in when one is not permitted). (2) Needs-attention list beside the maintenance pipeline (requests per workflow step, open requests by urgency). (3) Cash flow: 12-month invoiced and collected columns with an expenses line, totals and net, hover tooltips and a chart/table switch; beside it receivables: collection rate and amounts owed by lateness (not due, 1–30, 31–60, over 60 days). (4) Projects under way beside this week's due tasks. (5) Team workload (open and overdue tasks per person), fleet health, projects by stage. (6) Recent activity and low stock. Each block is shown only with the permission to read it | Redesigned (detailed dashboard) |
| `/admin/projects` | All projects | Table frame with toolbar (status quick views, search, More filters: customer, person) and count; due token on open projects | Redesigned |
| `/admin/projects/new` | One-step project creation | Card form: customer and site, then project | Localized |
| `/admin/projects/[id]` | One project | Header: name, status, due date, chief, customer link. One "Next step" panel driven by a single computed `next`; no second primary on the completion tab. Stage panel with history and move dialog. Tabs: overview (progress, team, details; team merged in), tasks, elevators, completion (when awaiting review), documents, finance, milestones, materials, handover, activity. Add elevator in a drawer; removals confirmed | Redesigned |
| `/admin/projects/[id]/completion` | Review the final completion | Header with status and reference; submission panels; decision panel with one primary | Redesigned (shared `CompletionView`) |
| `/admin/tasks` | All tasks | Table frame with toolbar; workload view | Partly localized (two column headers inline) |
| `/admin/tasks/[id]` | One task | Header: status, due token, priority. Progress bar; one "Next step" panel; details beside progress notes and photos; collapsible history | Redesigned (shared `TaskView`, 41 ternaries removed) |
| `/admin/elevators` | Fleet | Table frame with toolbar | Redesigned |
| `/admin/elevators/[id]` | One elevator | Header: status, customer and building, project link; "Edit profile" opens a drawer. Tabs: overview (technical profile and location), maintenance history (rows link to the request), documents, materials | Redesigned |
| `/admin/maintenance` | All maintenance requests | Table frame with toolbar (workflow quick views, search, More filters: customer, building, person, dates) and count | Redesigned |
| `/admin/maintenance/[id]` | One request | Header: request or visit status, urgency, customer, building and elevator; "Elevator history" secondary. Lifecycle indicator. Banners for waiting, rejected or closed. One "Next step" panel chosen in workflow order: validate report, review request, set appointment, assign visit. Two columns: what was asked, attachments, questions, visit, reports on the left; timeline, internal notes, contracts on the right | Redesigned |
| `/admin/contracts` | All contracts | Table with count | Localized |
| `/admin/contracts/new` | New contract in two steps | Customer picker panel, then contract panel | Localized |
| `/admin/contracts/[id]` | One contract | Header: state, customer, period; "End contract" secondary. Ended banner; "Next step: Plan a visit". Two columns: contract and covered elevators on one side, visits planned on the other | Redesigned |
| `/admin/customers` | Clients and buildings | Table with count; "New" only for `customer.manage`; customer types translated | Redesigned |
| `/admin/customers/new` | Add a client | Card form | Localized |
| `/admin/customers/[id]` | One customer | Header: type and city; archive (confirmed, ghost) and "New project" primary. Left: details (edit in a drawer), contacts (edit and confirmed remove), projects table. Right: buildings table (add in a dialog, only for `customer.manage`; it used to be shown to everyone), portal users table | Redesigned |
| `/admin/employees` | People | Table | Localized |
| `/admin/employees/new` | Add a person | Card form | Localized |
| `/admin/employees/[id]` | One person | Header: status, email, username. Tabs: account (profile, roles, sign-in, account status), work history (shared `WorkHistory`) | Redesigned |
| `/admin/finance` | Invoices, expenses, project margins | KPIs, tabs, table frames; "Mark paid" now confirmed | Redesigned (confirmation added) |
| `/admin/finance/invoices/new` | New invoice | Card form, max width 960 | Localized |
| `/admin/finance/invoices/[id]` | One invoice | Header: state, customer, draft or cancellation note. Lifecycle indicator; summary panel with payment progress; lines as a flush panel table; payments | Redesigned |
| `/admin/inventory` | Stock, movements, purchases, suppliers | Tabs with table frames; supplier archive now confirmed | Partly localized (empty-state texts and movement kinds inline) |
| `/admin/reports` | CSV exports | List of exports with descriptions | Localized |
| `/admin/audit` | Audit log | Always-visible filter grid; table | Localized |
| `/admin/search` | Global search | Search card; one flush panel per result kind | Localized |
| `/admin/notifications` | Notifications | Shared `NotificationsView` | Localized |
| `/admin/settings` | Redirect to the first allowed settings screen | — | Unchanged |
| `/admin/settings/project-stages` | Lifecycle stages | Title is the section name; settings tabs; intro; flush table with reorder and edit | Redesigned |
| `/admin/settings/completion-evidence` | Photo categories | Same pattern | Redesigned |
| `/admin/settings/roles` | Role permissions | Same pattern; role and permission names translated | Redesigned |
| `/admin/settings/email-sender` | Stored SMTP settings | Same pattern; banner says plainly that mail is sent with the server settings. Password never sent to the browser. Now requires `system.settings.manage` | Redesigned and secured |
| `/admin/reports/export/[name]`, `/api/*` | Downloads and APIs | — | Unchanged |

## Field (phone first)

| Route | Purpose | Layout after redesign | Status |
|---|---|---|---|
| `/field` | Today: my visits and tasks | Work lists | Unchanged layout; localized title |
| `/field/projects` | My projects | List | Partly localized (empty state inline) |
| `/field/projects/[id]` | One project for its team | Header: status, due token, reference. Tasks progress; one completion banner with its action; tasks to do, completed, site, elevators | Redesigned (was English) |
| `/field/projects/[id]/completion` | Submit the final completion | Shared `CompletionView` with the form | Redesigned |
| `/field/tasks/[id]` | One task | Shared `TaskView` | Redesigned |
| `/field/interventions/[id]` | One maintenance visit | Header: visit status, urgency, time. Next step (start); banners (sent, completed, returned); while writing: photos, parts, report form; then appointment, what to do, what the client reported, earlier maintenance, versions sent | Redesigned (was English) |
| `/field/notifications` | Notifications | Shared view | Localized |

## Client portal

| Route | Purpose | Layout after redesign | Status |
|---|---|---|---|
| `/portal` | Overview | Buildings, open requests | Localized title |
| `/portal/buildings` | My buildings and elevators | List | Partly localized (one empty text inline) |
| `/portal/elevators/[id]` | One elevator | Header: status, building; "Request maintenance" primary. Elevator facts; maintenance history with translated categories and outcomes | Redesigned (was English) |
| `/portal/requests` | My requests | List | Partly localized (inline bilingual texts) |
| `/portal/requests/new` | Request maintenance | One-column form in the order a person tells it | Partly localized (page texts inline); the form itself is localized |
| `/portal/requests/[id]` | One request and confirmation screen | Header: client status, building and elevator. Lifecycle indicator; one banner or one question panel for what happens now; request, attachments, questions, work done, timeline | Redesigned (dictionary keys replace ternaries) |
| `/portal/notifications` | Notifications | Shared view | Localized |
