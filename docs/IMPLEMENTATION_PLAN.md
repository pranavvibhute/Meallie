# Meallie — Implementation Plan

**Execution checklist; no estimated durations.** Work efficiently through the ordered P0 milestones. Start with the simplest complete owner-to-customer workflow and extend it with the remaining mandatory rules. Do not check an item until it has been implemented and verified; note failures/blockers instead. This plan replaces the old time-based roadmap as the implementation guide.

Source of truth: [Product specification](PROJECT_SPECIFICATION.md), [Architecture](ARCHITECTURE.md), [Database design](DATABASE_DESIGN.md), root [AGENTS.md](../AGENTS.md).

## Milestone 0 — Runnable foundation

- [x] Inspect existing repository; keep existing files and respect user changes.
- [ ] Scaffold React/Vite client and Express server using JavaScript ES modules; install selected stable compatible libraries and commit lockfiles. Scaffolds and the populated lockfiles were verified in the working tree. Commit pending.
- [x] Configure Tailwind CSS, shadcn/ui, routing, TanStack Query, shared API client and role-specific layouts.
- [x] Configure Express app factory/server entry, env validation, MongoDB Atlas connection, JSON request limits, central error handling, /api/v1/health and Vite API proxy.
- [x] Add ignored .env files, .env.example placeholders, lint/test/build scripts; document actual Node version.
- [x] Set up isolated test database configuration, refuse primary DB use in tests, confirm Mongo transaction support and index setup.
- [x] Verify both dev servers and health response. If Atlas credentials are unavailable, request them safely or explain how to set them locally; continue independent tasks when possible.
**Acceptance:** project installs and starts; API health responds; client communicates with API; no secrets committed.

**Verification status (19 December 2026):** the current results are consolidated in README and SUBMISSION_READINESS.md. Unit/API, isolated Atlas, frontend UI and build checks pass. The latest full browser persistence workflow is blocked at Atlas DNS; earlier end-to-end acceptance is historical. Human submission work remains unchecked.

## Milestone 1 — Identity and business setup (AUTH-01, CFG-01)

- [x] User model with normalized unique email, owner/customer roles, active flag and ledgerVersion.
- [x] Authorized owner bootstrap script; no public owner signup. Use environment credentials and no committed default password.
- [x] Singleton business settings, invitation rotation and invite-based customer registration; hash password/invite secret as appropriate.
- [x] JWT login/logout/me, auth and role/ownership middleware, cookie/Origin protection and rate limits; validate all request inputs.
- [x] Owner configuration APIs: business profile, timezone, operating days, billing cycle, confirmation mode, sessions, variants/prices. Archive referenced settings.
- [x] Login/registration UI, protected routes and owner settings/customer list UI; authenticate through real API and clear cache on logout.
- [x] Test invalid invite, duplicate email, invalid login, role escalation, cross-customer access; verify owner bootstrap and working invite flow.
**Acceptance:** owner configures business, invites customer; customer joins, signs in and cannot access owner actions. Owner sees registered customer.

## Milestone 2 — Daily menu → order → fulfilment (MENU-01/02, ORD-01/04, KIT-01)

- [x] Define daily menu per date/session with unique index, draft/published state, active window/cutoff, manual open/closed override, fixed combos and dish/variant offerings and prices. Closing a published menu preserves its publication state for explicit reopening.
- [x] Build create/edit/publish/close/copy menu APIs. Validate date/session, operating days, price fields and variant references. Make current menu endpoint show only authorized active offerings.
- [x] Owner menu editor and customer mobile-first current menu UI with quantities, plate variant and optional instructions.
- [x] Order schema with snapshots, one unique record per customer/date/session, source/creator, acknowledgement, revision and state history.
- [x] Server pricing, positive quantity validation and session/cutoff rules. Use safe integer paise. Implement auto/manual confirmation, duplicate prevention and authoritative totals.
- [x] Owner order list, preparation view with counts grouped by dish/variant and status, confirm/reject/fulfil actions; customer active order and history UI.
- [x] Enforce PLACED → CONFIRMED/REJECTED/CANCELLED, CONFIRMED → FULFILLED/CANCELLED/PLACED (manual reconfirmation on edit). Terminal records cannot silently change.
- [x] Test valid placement, tampered amount, duplicate/concurrent order, role restrictions and valid/invalid transitions.
**Acceptance:** owner publishes lunch menu; customer places unique valid order; owner confirms, sees preparation count and fulfils; both see history.

## Milestone 3 — Order flexibility and manual reconciliation (ORD-02/03)

- [x] Implement owner-created orders (source and creator recorded), including retrospective records requiring explicit customer acknowledgement of price and quantities.
- [x] Enforce billability gate for acknowledgement; rejected/unacknowledged manual records never billed.
- [x] Allow customer edit/cancel of eligible nonterminal order before cutoff; preserve snapshots of unchanged items and validate changed items/prices. For manual mode return changed confirmed order to PLACED for reconfirmation.
- [x] Use revision-aware updates, return 409 on stale writes. After cutoff create change/cancellation request; owner approves/rejects without silently changing existing order. Require customer assent for changed price.
- [x] Add real UI for customer review/acknowledgement, editing/cancellation and owner decisions, with visible status, price and reason.
- [x] Test cutoff, duplicate requests, approval/rejection, stale revisions, acknowledgement and price history. Simpler MVP disallows reordering after terminal cancellation/rejection if documented.
**Acceptance:** verbal meals are represented transparently and customers can request corrections to active orders without hidden historical changes.

## Milestone 4 — Bills and ledger (BILL-01/02, LEDGER-01)

- [x] Implement timezone-aware weekly/monthly period calculation and bill schema with immutable itemized snapshots and unique customer/period index.
- [x] Generate finalized bills for closed eligible periods on owner action. In Mongo transaction serialize customer financial writes, assign each eligible fulfilled acknowledged order once, include approved adjustments as applicable, validate write counts. Ensure idempotent generation and reject overlapping periods.
- [x] Implement documented late acknowledged order inclusion in next eligible period, labelled with original service date; never silently drop it.
- [x] Create shared server balance calculation using finalized charges + approved linked adjustments - verified payments, separate unbilled charges. Carry-forward is display only, never recharged.
- [x] Implement scoped bill list/detail and ledger APIs plus owner generation and customer itemized bill/history UI.
- [x] Test eligible vs cancelled/unfulfilled orders, boundary dates, price changes, duplicate generation/concurrency and carry-forward.
**Acceptance:** manually calculated bill matches API/UI; repeated requests yield only one bill; owner/customer read same amount.

## Milestone 5 — Payments and disputes (PAY-01, DIS-01)

- [x] Implement payment schema linked to specific customer/bill, positive amount in paise, CASH/UPI, reference where required, PENDING/VERIFIED/REJECTED and audit data.
- [x] Customer submits payment; owner verifies/rejects or records directly through same validated financial service. Use transactions/ledger guard; prevent repeated verification and overpayment. Handle partial payments.
- [x] Implement order-specific dispute data with OPEN/APPROVED/REJECTED and reason/resolution. Approve immutable signed corrections separately from original records, enforce cumulative correction bound and no negative outstanding, attach to bill now or on later billing. Reject duplicate resolution.
- [x] Build owner verification/dispute actions and customer payment/acknowledgement/dispute histories; reflect server-confirmed balances only.
- [x] Test pending/rejected/verified payments, concurrent verification, overpayment, adjustment bounds, duplicate correction and original history.
**Acceptance:** a partial verified payment reduces bill exactly once; approved correction adjusts balance exactly once. Both parties see matching updated due and audit history.

## Milestone 6 — Dashboards and final product integration (DASH-01)

- [x] Owner dashboard: today/session order counts, preparation summary, customers, billed totals, outstanding and navigation to actions.
- [x] Customer dashboard: active menu/order, history, outstanding vs unbilled, previous bills and payment status.
- [x] Complete all P0 screens; remove dead navigation and placeholder actions. Use accessible, responsive owner and customer layouts, meaningful empty/loading/error states, clear form validation.
- [x] Query invalidation after mutations; clear user-scoped cache on switching account. Use real stored data, not static chart metrics.
- [x] Provide safe synthetic demo seed or documented reproduction scenario; include a fulfilled prior-period order to demonstrate bill generation without weakening period restrictions.
- [x] Walk through both user roles on desktop/mobile-sized viewport.
**Acceptance:** configured owner and invited customer complete every core operation without database edits or external API clients.

### Meal history calendar (CAL-01)

- [x] Implement monthly calendar aggregation API using
      existing order records and approved adjustments.
- [x] Build reusable monthly calendar component with
      month navigation and date selection.
- [x] Implement customer-specific meal history calendar.
- [x] Implement owner calendar with customer filtering.
- [x] Display date-wise order details, meal sessions,
      quantities, historical prices and statuses.
- [x] Display accurate daily billable amounts.
- [x] Handle empty dates, loading and API errors.
- [x] Verify month boundaries, timezone handling,
      cancelled orders and customer access restrictions.

## Milestone 7 — Final verification and submission

### Critical automated backend checks (Vitest + Supertest)
- [x] Authentication and invite failure/duplicate cases; customer cannot access another user's records or owner API.
- [x] Invalid input, unauthorized role, tampered prices, quantity limits, duplicate orders and invalid status transition.
- [x] Cutoff and manual override logic, owner-created acknowledgement requirement, stale revisions and preserved price snapshots.
- [x] Bill eligibility, timezone boundaries, duplicate/concurrent generation, correct assignment and late orders, carry-forward.
- [x] Pending payment exclusion, partial payment, duplicate/concurrent verification, overpayment rejection.
- [x] Dispute correction applied once, immutable originals, no negative balance.
- [x] Database write failure leaves no partially applied financial changes.

### Manual acceptance
- [x] Fresh documented setup → secure owner setup → invite → customer register → configure menu → order → confirm → fulfil → bill → submit and verify partial payment → dispute/resolve → matching outstanding. Verified initial owner bootstrap separately and full workflow through Playwright using separate profiles.
- [x] Responsive role-specific layouts, invalid forms, empty/loading states, error recovery, logout and different-user cache.
- [x] Run actual lint/test/build commands. Record exact results, fixes and remaining limitations; do not mark blocked or skipped checks as passing.

### Submission preparation
- [x] README accurately describes actual implementation, architecture, prerequisites, environment variables, setup/run/test commands, screenshots/demo and known limitations.
- [ ] Human records 3–5 genuine CodeZero development activities directly in README: task, assistance, independent verification, final outcome. No separate CODE0_USAGE.md required.
- [ ] Review Git diffs and history, exclude .env/secrets and real personal data, keep meaningful commits.
- [ ] Verify fresh-clone instructions; user publishes public GitHub repository and shares link. Public application hosting not required.

## P1 — only after all P0 checks are complete, if requested

Reusable menu templates, scheduled bill generation, capacity limits, substitute proposal approval, optional ordering restrictions for outstanding balances, PDF/CSV exports and richer analytics. No extra feature is needed just to make the project look bigger. Document any deferred feature honestly.

## Definition of done

The core workflow functions across real React pages, Express APIs and MongoDB Atlas. Critical data and authorization rules are enforced server-side, relevant tests have actual recorded results, the README is reproducible, and the author can explain the implementation. A generated plan or a passing frontend build alone is not completion.

### Final correctness pass - 19 December 2026

- [x] B1: serialize competing publication and window edits; distinct-menu and window-update Atlas regressions pass.
- [x] B2: monotonic new bill periods, exact replay and labelled late routing; monthly and weekly regressions pass.
- [x] B4: scoped payment UUID replay, changed-payload conflict, distinct identical cash receipts; frontend retry and Atlas regressions pass.
- [x] B5: append proposal and decision history with actors, reasons and times across repeated requests; regression passes.
- [x] B3: typed subdocuments, enums, integer/positive constraints; direct model tests and read-only compatibility audit (13 records) pass. No migration/deletion performed.
- [x] B6: schedule-guarded placement acceptance with transactional insertion; close/price-edit concurrency and failure rollback pass.
- [x] B7/B9/B13/B14: retained historical choices, special-name quantity grouping, sanitized request-ID logs and per-suite test namespaces; applicable tests pass.
- [x] Owner dispute review shows original meal; private/no-store headers and order/optional bill cursors verified. Existing visuals retained.
- [x] Both lints; 20 frontend tests; 21 backend unit/API tests; 10 isolated Atlas tests; 4 UI browser tests; production build.
- [x] Equivalent clean-directory lockfile installs, both unit suites and build; candidate secret/ignore review; final whitespace verification.
- [ ] Latest full owner/customer Atlas browser workflow: sandbox querySrv ETIMEOUT; network-enabled rerun declined. Run README command locally.
- [ ] Commit runnable application/tests/lockfiles/docs after author review; publish the intended repository/branch.
- [ ] Genuine CodeZero evidence and independent understanding remain human-dependent; no marks/evidence fabricated.

The original evaluation is preserved. Its resolution appendix and SUBMISSION_READINESS.md identify partially addressed pagination, deferred nonblocking issues and current verification limits. No commit/push/deploy was performed.
