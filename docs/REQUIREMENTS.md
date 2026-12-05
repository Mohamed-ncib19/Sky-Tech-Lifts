# Requirements

> **Status (2026-12-05):** Specification sections 1–23 integrated. §1–§8 below cover the original scope (modules A–I, design, security); §12–§22 keep the specification's own section numbers.
> Items the specification leaves open are in `ASSUMPTIONS.md`.

Requirement IDs are stable. Tests and tasks reference them.
"Admin" below means any user holding the relevant admin permission (Super Admin or Admin by default).

---

## 1. Product context (specification §1)

| ID | Requirement |
|---|---|
| CTX-01 | The product is an internal, web-based business management platform for an elevator company, not a presentation website. |
| CTX-02 | It serves hotels and resorts, residential, commercial and office buildings and other large buildings as customers' sites. |
| CTX-03 | The company's operating model (manufacture, buy and install, or both) is unconfirmed; workflows must be configurable and no business rule may be invented. |

## 2. Modules (specification §2)

### A — Dashboard

| ID | Requirement |
|---|---|
| DSH-01 | The dashboard is the entry point after sign-in and uses real database information only. |
| DSH-02 | Business KPIs: active projects, total elevators, completed projects, installations in progress, pending payments, total revenue, upcoming deadlines, maintenance interventions. |
| DSH-03 | Project overview: recent projects, progress, status, delayed projects, upcoming milestones. |
| DSH-04 | Operational overview: recent activity, upcoming tasks, employee assignments, low-stock alerts, recent payments and invoices. |
| DSH-05 | KPI cards, charts, activity feeds and status indicators are reusable components. |
| DSH-06 | Each user sees only the figures their permissions allow (for example no financial KPIs without finance permissions). |

### B — Projects

| ID | Requirement |
|---|---|
| PRJ-01 | A project has: reference, name, client, address, contact, project manager, start date, expected completion date, contract value, status, description, elevators, assigned employees, documents, financial information, activity history. |
| PRJ-02 | The lifecycle is configurable. Default stages: initial request, quotation and proposal, contract signed, technical study, procurement, manufacturing (optional), delivery, installation, testing and commissioning, final handover, maintenance. |
| PRJ-03 | Progress tracking, milestones, deadlines and task assignments are supported. |
| PRJ-04 | The project detail has sections: overview, elevators, tasks and milestones, team, documents, expenses and payments, activity history. |
| PRJ-05 | A project can be created, saved, listed, opened, linked to a customer, and shows its elevators and status (first vertical slice). |

### C — Elevators

| ID | Requirement |
|---|---|
| ELV-01 | Each elevator has its own profile: reference or serial number, project, building, type, manufacturer, capacity (kg or passengers), number of floors, speed (m/s), installation date, warranty, technical specifications, status, maintenance history. |
| ELV-02 | Statuses: planned, in procurement, manufacturing, ready for delivery, installation in progress, operational, under maintenance, out of service. |
| ELV-03 | A project can have several elevators. |
| ELV-04 | Technical specifications are extensible. |

### D — Clients and buildings

| ID | Requirement |
|---|---|
| CUS-01 | A customer has: name, contact persons, phone, email, address, type, projects, elevators, contracts, financial history, notes, documents. |
| CUS-02 | One customer can have several buildings and several projects. |

### E — Employees and teams

| ID | Requirement |
|---|---|
| EMP-01 | Employee profiles with job title, contact information, project and task assignments, activity history, account permissions. |
| EMP-02 | Categories include engineers, project managers, installation and maintenance technicians, administrative, finance and management staff. |
| EMP-03 | Role-based access control: a technician has no automatic access to financial information. |

### F — Inventory and suppliers

| ID | Requirement |
|---|---|
| INV-01 | Inventory catalogue with stock quantities, suppliers, purchase records, stock alerts. |
| INV-02 | Stock changes only through traceable stock movements; quantities are never edited directly. |
| INV-03 | Materials can be allocated to projects; consumption history is kept. |

### G — Finance and invoices

| ID | Requirement |
|---|---|
| FIN-01 | Customer invoices, payments received, outstanding payments, supplier invoices, project and operational expenses, revenue, project profitability, financial reports. |
| FIN-02 | Default currency TND; currency is not hardcoded through the application. |
| FIN-03 | Financial calculations use exact decimal arithmetic and traceable transactions. |

### H — Maintenance and after-sales

| ID | Requirement |
|---|---|
| MNT-01 | Maintenance contracts, scheduled inspections, maintenance requests, interventions, assigned technicians, intervention reports, spare parts consumed, breakdown history, maintenance history per elevator. |
| MNT-02 | Every maintenance record is linked to its elevator, building and customer. |

Detailed workflows: §15–§18.

### I — Documents and reports

| ID | Requirement |
|---|---|
| DOC-01 | Central document management for contracts, drawings, quotations, invoices, installation, maintenance and inspection reports. |
| DOC-02 | Uploads are private, categorised, linked to projects or elevators, with controlled access. No uploaded file is publicly reachable. |

## 4. Execution tracking (specification §4)

| ID | Requirement |
|---|---|
| TRK-01 | `docs/` holds: PROJECT_OVERVIEW, REQUIREMENTS, ARCHITECTURE, DATABASE_DESIGN, EXECUTION_PLAN, DECISIONS, ASSUMPTIONS, TESTING_STRATEGY, CHANGELOG. |
| TRK-02 | `TASKS.md` at the repository root is the single source of truth for progress; each task has ID, description, priority, dependencies, status, acceptance criteria, verification method. |
| TRK-03 | A task is completed only after verification. Documentation stays consistent with the repository. |

## 6. Interface (specification §6)

| ID | Requirement |
|---|---|
| UI-01 | Professional enterprise look: dark navy sidebar, white or very light grey background, blue primary accent, subtle borders and shadows, clear hierarchy, consistent spacing. |
| UI-02 | No excessive gradients, unnecessary animation, oversized cards, purposeless decoration or crowded dashboards. |
| UI-03 | Sidebar order: Dashboard, Projects, Elevators, Clients & Buildings, Employees, Inventory, Suppliers, Finance, Maintenance, Documents, Reports, Settings. |
| UI-04 | Header: page title, breadcrumbs where useful, search, notifications, user profile. |
| UI-05 | Responsive layouts; useful empty states; clear loading and error states. |
| UI-06 | No broken buttons or fake interactions in completed modules. |

## 8. Security and quality (specification §8)

| ID | Requirement |
|---|---|
| SEC-01 | Secure authentication, password hashing, appropriate session management. |
| SEC-02 | Role-based access control with server-side authorization. |
| SEC-03 | Input validation and protection against common web vulnerabilities. |
| SEC-04 | Secure file uploads; secrets never in the frontend or the repository. |
| SEC-05 | Audit logging for sensitive operations. |
| SEC-06 | Automated tests for critical logic: authentication and authorization, project creation and updates, elevator relationships, financial calculations, inventory movements, payments, maintenance assignments. |

---

## 12. Project chief management and accounts

### Account administration

| ID | Requirement |
|---|---|
| CHF-01 | Only an authorized administrator can create and manage project chief accounts. |
| CHF-02 | Admin creates a chief account with either a username plus initial password, or a secure invitation link. |
| CHF-03 | An initial password set by an admin must be changed at first login. |
| CHF-04 | Admin records personal and professional information for the chief. |
| CHF-05 | Admin assigns a chief to one or several projects. |
| CHF-06 | Admin reassigns a project from one chief to another; the previous assignment is kept as history. |
| CHF-07 | Admin activates and deactivates accounts. Deactivation ends all active sessions immediately. |
| CHF-08 | Admin resets a chief's credentials. |
| CHF-09 | Admin reviews a chief's work and performance history (projects, tasks, interventions, approval and rejection counts). |
| CHF-10 | Every chief has an individual account. Shared accounts are not supported. |

### Chief dashboard

| ID | Requirement |
|---|---|
| CHF-11 | After login the chief sees a personal dashboard limited to data they are authorized to access. |
| CHF-12 | Dashboard shows: assigned projects; pending, in-progress, completed and overdue tasks; upcoming deadlines; assigned maintenance interventions; pending maintenance reports; recent project activity. |
| CHF-13 | The dashboard is usable on a phone and prioritizes today's work. |

### Chief permissions

| ID | Requirement |
|---|---|
| CHF-14 | A chief can: view assigned projects, project details and elevator specifications; view assigned tasks; update task status; add progress notes; upload progress photos, technical documents and reports; report problems and delays. |
| CHF-15 | A chief can submit project completion requests and final installation photographs. |
| CHF-16 | A chief can view assigned maintenance interventions and submit intervention reports. |
| CHF-17 | A chief cannot: create administrator accounts; access company-wide financial reports; modify other employees' accounts; delete projects; change global settings; approve their own final completion; approve maintenance requests. |
| CHF-18 | All permissions are enforced on the server. Interface hiding is not a control. |

---

## 13. Task management and project execution tracking

### Tasks

| ID | Requirement |
|---|---|
| TSK-01 | Admin or an authorized project manager creates tasks on a project and assigns them to a chief or another employee. |
| TSK-02 | A task has: reference, title, description, project, optional elevator, assignee, creator, priority, start date, due date, status, completion percentage, attachments, comments and progress updates, creation and modification timestamps. |
| TSK-03 | Statuses: To Do, Assigned, In Progress, Pending Approval, Blocked, Completed, Rejected / Requires Correction. |
| TSK-04 | A task can be flagged as requiring approval. Completing such a task moves it to Pending Approval instead of Completed. |
| TSK-05 | The assignee receives a notification on assignment. |
| TSK-06 | The assignee updates status and completion percentage, and adds progress notes and photos. |
| TSK-07 | Admin or an authorized manager approves a Pending Approval task or returns it for correction with a mandatory reason. |
| TSK-08 | The reviewer of a task cannot be its assignee. |
| TSK-09 | Completed tasks stay on the project with their history and documents. |
| TSK-10 | Blocking a task requires a reason. |

### Tracking and accountability

| ID | Requirement |
|---|---|
| TSK-11 | Admin has a global task view across all projects. |
| TSK-12 | Views: by project, by chief, overdue, completed, blocked, upcoming deadlines. |
| TSK-13 | Task completion statistics are available per project and per chief. |
| TSK-14 | The system records who created, assigned, modified, submitted, approved or rejected each task, and when. |

---

## 14. Final project completion and photographic evidence

| ID | Requirement |
|---|---|
| CMP-01 | A project never becomes completed through a direct status change by a chief. |
| CMP-02 | The chief uses "Submit Final Completion" on the project. |
| CMP-03 | Submission requires: final installation photographs, completion description, completion date, technical observations, and an explicit confirmation that required installation work is complete. Supporting documents are optional. |
| CMP-04 | Photographic evidence is mandatory. Multiple photographs are supported. |
| CMP-05 | Admin configures evidence categories (for example cabin, landing doors, control panel, machine room, finished installation) and marks which are required. |
| CMP-06 | A submission is refused until every required category has at least one photograph and every task marked "required for completion" is completed. |
| CMP-07 | On submission the project status becomes **Pending Final Approval** and admins are notified. |
| CMP-08 | Admin can view all photographs, the completion report, the project's task history and the associated elevator records. |
| CMP-09 | Admin can: approve, reject, request additional photographs, request corrections or additional work. |
| CMP-10 | Any decision other than approval requires a reason. |
| CMP-11 | On approval: project marked completed; approval date and approving admin recorded; photographs and report preserved; elevator installation status updated; project becomes eligible for handover and after-sales. |
| CMP-12 | On any other decision: project returns to its operational status; chief is notified; chief can correct and resubmit. |
| CMP-13 | Every submission and every decision stays in the project history and remains viewable. |
| CMP-14 | Completion is a dedicated entity with multiple files, file metadata, upload timestamps, uploader identity, approval status and review history. |
| CMP-15 | Files are held in private storage with controlled access. |
| CMP-16 | The submitter of a completion cannot review it. |

---

## 15. Client portal — maintenance requests

### Client accounts

| ID | Requirement |
|---|---|
| CLP-01 | Admin creates and manages client accounts. |
| CLP-02 | A client account is linked to one customer and to that customer's authorized buildings. |
| CLP-03 | One customer can have several client users. |
| CLP-04 | A client sees only: own company information, own buildings, own elevators, own maintenance requests, own maintenance history. |
| CLP-05 | A client cannot see internal tasks, other customers, employee records or financial information unless explicitly authorized. |
| CLP-06 | The portal is simple and responsive, including on phones. |

### Client dashboard

| ID | Requirement |
|---|---|
| CLP-07 | Dashboard shows: registered buildings, installed elevators, upcoming maintenance appointments, active requests, pending requests, completed interventions, recent maintenance history. |

### Submitting a request

| ID | Requirement |
|---|---|
| CLP-08 | The client selects: building, elevator, preferred date, preferred time (optional), description, category, urgency, and optional photographs or documents. |
| CLP-09 | Categories: preventive maintenance, elevator inspection, technical problem, elevator malfunction, unusual noise or vibration, door problem, other. |
| CLP-10 | The preferred date is a preference. It is never treated as a confirmed appointment. |
| CLP-11 | A submitted request has status **Pending Admin Review** and a unique reference. |
| CLP-12 | The client sees a confirmation screen with the request number and the requested date. |
| CLP-13 | The client can follow the status of each request and reply when more information is requested. |

---

## 16. Administrator — maintenance request management

| ID | Requirement |
|---|---|
| MRQ-01 | A central list shows: reference, client, building, elevator, category, requested date, submission date, status, assigned chief, priority. |
| MRQ-02 | Filters: pending, approved, rejected, assigned, scheduled, completed, client, chief, building, date range. |
| MRQ-03 | The request detail shows: client, building and elevator information; issue description; submitted photographs; requested date and time; the elevator's previous maintenance history; previous requests for the same elevator; related maintenance contracts; existing interventions and assignments. |
| MRQ-04 | Admin can approve the request. |
| MRQ-05 | Admin can reject the request with a mandatory reason. |
| MRQ-06 | Admin can request additional information from the client. |
| MRQ-07 | Admin can propose another date. |
| MRQ-08 | Admin can confirm a maintenance appointment. |
| MRQ-09 | Admin can assign the intervention to a project chief. |
| MRQ-10 | Admin can add internal notes that clients never see. |
| MRQ-11 | The requested date and the confirmed appointment date are stored and displayed as distinct facts. |
| MRQ-12 | An assignment includes: chief, scheduled date, scheduled time (optional), instructions, priority, elevator, building, client, internal notes. |
| MRQ-13 | The assigned chief is notified, and the intervention appears in their dashboard and work list. |

---

## 17. Maintenance execution workflow

| ID | Requirement |
|---|---|
| MEX-01 | The chief sees assigned interventions, the client's original request, the elevator's technical information and its previous maintenance history. |
| MEX-02 | The chief confirms that the intervention has started. |
| MEX-03 | The chief records technical observations, work performed, spare parts used, start and end time, and recommendations, and uploads photographs. |
| MEX-04 | The completion report contains: intervention reference, elevator reference, building, assigned chief, date of intervention, work performed, technical findings, parts replaced or consumed, recommendations, before-and-after photographs where applicable, completion status. |
| MEX-05 | On report submission the intervention becomes **Pending Admin Validation**. |
| MEX-06 | Admin can approve the intervention, reject the report, request additional information, or request a follow-up visit. |
| MEX-07 | On approval: intervention marked completed; elevator maintenance history updated; photographs and documents preserved; client notified; maintenance request closed; chief's intervention history updated. |
| MEX-08 | Further work creates a new follow-up intervention linked to the original. The original report is never deleted or overwritten. |
| MEX-09 | A corrected report is a new version. Earlier versions remain viewable. |
| MEX-10 | The submitter of a report cannot validate it. |

---

## 18. Maintenance history and audit trail

| ID | Requirement |
|---|---|
| MHI-01 | Admin can review the full history of every request: original request, requested date, submission date, description, attachments, admin review, approval or rejection, assigned chief, assignment date, scheduled appointment, rescheduling history, intervention start, work performed, photographs, parts consumed, completion report, final validation, client notification. |
| MHI-02 | Every elevator has a chronological maintenance history. |
| MHI-03 | A client sees the maintenance history of their own elevators and company only. |
| MHI-04 | Modifying or rescheduling a request never overwrites earlier records. |
| MHI-05 | The event history is traceable: every event has an actor and a timestamp. |

---

## 19. Role and permission model

| ID | Requirement |
|---|---|
| RBAC-01 | Initial roles: Super Admin, Admin, Project Manager, Project Chief, Technician, Client, Finance. |
| RBAC-02 | Permissions are granular and configurable per role. |
| RBAC-03 | **Admin:** create chief accounts; create client accounts; create and assign projects; create and assign tasks; review final completion submissions; review maintenance requests; assign interventions; review and approve intervention reports; access maintenance histories. |
| RBAC-04 | **Project Manager:** manage authorized projects and their assignments and tasks. |
| RBAC-05 | **Project Chief:** access assigned projects; execute assigned tasks; submit progress; upload project photographs; submit final completion; access assigned interventions; submit maintenance reports. |
| RBAC-06 | **Technician:** execute assigned operational tasks and interventions. |
| RBAC-07 | **Client:** access own buildings and elevators; submit maintenance requests; select preferred dates; view request status; view approved maintenance history. |
| RBAC-08 | **Finance:** access authorized financial modules; no automatic access to unrelated technical administration. |
| RBAC-09 | **Super Admin:** full configuration and access, including role and permission configuration. |
| RBAC-10 | Access control is enforced at the backend and, where appropriate, at database query level. |

The default permission matrix is in `ARCHITECTURE.md` §4.

---

## 20. Data requirements

| ID | Requirement |
|---|---|
| DAT-01 | The data model covers project execution, account management and maintenance entities listed in specification §20 (refined in `DATABASE_DESIGN.md`). |
| DAT-02 | No fact has two independent sources of truth. |
| DAT-03 | Operations touching several related records run in one transaction. |
| DAT-04 | Status histories, reviews, events and audit records are append-only. |

---

## 21. Notifications

| ID | Requirement |
|---|---|
| NTF-01 | Notifications are stored in the database with read/unread status and a link to the relevant record. |
| NTF-02 | **Admin receives:** new maintenance request; project completion submitted; task awaiting approval; maintenance report awaiting validation; overdue project task. |
| NTF-03 | **Chief receives:** new project assignment; new task assignment; task deadline approaching; maintenance intervention assignment; completion submission rejected; maintenance report requiring correction. |
| NTF-04 | **Client receives:** request received; request approved; appointment confirmed; appointment rescheduled; request rejected with explanation; maintenance completed. |
| NTF-05 | Email or other external delivery can be added as a configurable extension without changing the workflows. |
| NTF-06 | A notification never reveals data the recipient is not authorized to open. |

---

## 22. Acceptance criteria

The modules are complete only when scenarios A–G pass end to end. They are specified step by step, with their automated test mapping, in `TESTING_STRATEGY.md` §4.

| Scenario | Proves |
|---|---|
| A — Project chief account | CHF-01..10, CHF-11, RBAC-05 |
| B — Project task execution | TSK-01..10, TSK-14, NTF-03 |
| C — Final elevator installation submission | CMP-01..16 |
| D — Client maintenance request | CLP-01..13, NTF-02 |
| E — Admin maintenance assignment | MRQ-03..13, NTF-03 |
| F — Maintenance execution and closure | MEX-01..10, NTF-04 |
| G — Maintenance history | MHI-01..05, CLP-04 |

---

## Non-functional requirements

| ID | Requirement |
|---|---|
| NFR-01 | **Authorization:** every server entry point checks permission and data scope. Requests for records outside the caller's scope return "not found". |
| NFR-02 | **Files:** private bucket, no public URLs, access through short-lived signed links issued after a permission check. Type and size validated on the server. |
| NFR-03 | **Passwords:** stored with a modern password hash; login is rate limited; reset and invitation tokens are single-use and expire. |
| NFR-04 | **Auditability:** every state-changing action writes an audit record with actor, time, entity and change. |
| NFR-05 | **Mobile:** field and client experiences work on a 360 px wide screen, including photo capture and upload on a slow connection. |
| NFR-06 | **Integrity:** append-only tables reject updates and deletes at database level. |
| NFR-07 | **Time:** instants stored in UTC; calendar dates (preferred date, appointment date, due date) stored as dates and shown in the company time zone. |
| NFR-08 | **No destructive deletes** of business records. Records are archived or cancelled, with history kept. |

---

## Open questions

Assumptions and unanswered questions are tracked in `ASSUMPTIONS.md`.
