# UX/UI Audit — Sky Tech Lifts

Date: 2026-12-06

## Scope

Existing Next.js 16 + Astryx 0.7.19 platform. Three areas: admin (`/admin`), field (`/field`, project chiefs), portal (`/portal`, clients). Modules: projects, tasks, elevators, maintenance, customers, employees, finance, inventory, contracts, documents, reports.

## Findings (summary)

### Critical
- C1 Admin dashboard stacked KPI tiles before "needs attention" — `src/app/admin/page.tsx`. Fixed by next-step strip + two-column Today.
- C2 Project page had up to 11 tabs; tab bar wrapped on laptop. Fixed: 5 tabs + More.
- C3 Status shown via `Badge` (counts) — status and counts looked identical. Fixed: status indicator component.
- C4 Every table inside a `Card` — card soup. Fixed: tables out of cards.

### High
- H1 Flat sidebar up to 13 entries, no groups. Fixed: grouped sidebar with New menu.
- H2 One width cap (1280) for all pages. Fixed: varied content widths.
- H3 Long forms in small dialogs (invoice lines, elevator profile). Fixed: drawer pattern.
- H4 No global search shortcut. Fixed: command palette (Ctrl K).
- H5 Dashboard shows totals not actions. Fixed: next-step strip.
- H6 No visual identity beyond navy rail + blue accent. Theme "Machine Room" defined.

### Medium
- M1 Proportional figures for money/quantities/refs. Fixed: tabular nums.
- M2 Wording: "Clients & buildings", "People".
- M3 Loading skeletons, empty states with next action, error states.
- M4 Phone layout: sticky primary action at 360px — still pending.

### Low
- L1 Relative dates — pending.
- L2 Next-step strips on other record pages — pending.

## What is implemented vs placeholder
All core modules functional. Open items: elevator profile page (P3-001), milestones (P3-002), documents module (P3-008), finance completion. Phone pass pending.

## Proposed improvements
See docs/UX_IMPROVEMENT_PLAN.md.
