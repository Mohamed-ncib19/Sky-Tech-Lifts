# Execution plan — Option A: implement missing phases, then performance + design

**Approach:** Option A (verification-first + implement the missing code), per user decision.

## 1. Genuinely missing code — STATUS

| ID | Gap | Status |
|----|-----|--------|
| P3-001 | Elevator profile detail page + edit + TEST | ✅ DONE |
| P5-G | `tests/e2e/scenario-e.spec.ts` missing | ✅ DONE (written, not yet browser-run) |
| P1-021 | Per-role behaviour authorization tests | ✅ DONE (8 tests pass) |
| X-006 | Header search box (spec §6) | ⬜ enhancement, after core gaps |

## 2. Implemented but untested ([~]) → now tested

| ID | Item | Status |
|----|------|--------|
| P3-002 | Milestones tab with progress | ✅ DONE: `tests/integration/milestones.test.ts` (6 tests pass) |
| P3-008 | Documents module | ✅ DONE: `tests/integration/documents.test.ts` (6 tests pass) |
| P6-001/P6-002 | Suppliers + stock (inventory) | ✅ DONE: `tests/integration/inventory.test.ts` (8 tests pass) |
| P6-005/P6-007 | Invoices, payments, profitability (finance) | ✅ DONE: `tests/integration/finance.test.ts` (9 tests pass) |

## 3. Still [~] — need tests

P1-020 roles config · P2-017 work history · X-001 live · X-007 thumbnails · P6-003/004/006/008/009 · P7-001..007

## 4. E2e suites to run together

scenario-e (new ✅ written) · scenario-f · scenario-g · scenario-h · chain-d-to-g · scenario-live · Phases 1-3 specs

## 5. After implementation: performance + design (per user request)

Pagination (P7-007) · thumbnails end-to-end (X-007) · rate limits + session cleanup (P7-006) · load test · CSP · visual polish

## Baseline (green)

- unit: 149 passed · integration: running (expected 423: +9 finance) · build: clean (last full check) · astryx doctor: 0 failures
