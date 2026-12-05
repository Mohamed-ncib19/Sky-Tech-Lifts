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
