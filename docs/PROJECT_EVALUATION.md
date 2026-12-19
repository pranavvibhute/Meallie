# Meallie project evaluation

Evaluation date 19 December 2026. Independent review of the current working tree for the Frigga Cloud Software Developer Intern assessment.

This is an evaluation-only report. Recommendations have not been implemented. Existing uncommitted work was preserved. Source references use repository-relative paths and line numbers from the reviewed working tree.

## A. Executive summary

Meallie solves a credible problem for an independent home-food business and recurring customers. Shared meal records, explicit acknowledgement of verbal meals, historical prices, itemized bills and separate corrections are appropriate responses to competing handwritten and spreadsheet accounts. The implementation substantially delivers that workflow using MongoDB, Express, React and Node.js.

The strongest engineering is in the financial workflow. Integer paise, compound unique order keys, immutable-by-workflow bill snapshots, transactional allocation, customer ledger serialization, verified-only payments and separate corrections avoid several common accounting errors. Frontend features now have useful component, form, hook and utility boundaries.

The current submission is incomplete. Git tracks documentation only. Application directories, lockfiles, ignore rules and screenshots remain untracked. The README's required CodeZero activity table contains only Pending entries. Passing tests do not cover several concurrency, retry and billing chronology gaps identified below.

**Verdict — suitable for a local demonstration, pending a focused correctness and submission pass before final submission.** Additional marketplace, payment-gateway or other out-of-scope features would provide little assessment benefit.

**Provisional score — 63/100 awarded, with 5 interview marks pending.** This is 63/95 across assessable categories. If only the interview changes, the total becomes 63–68/100. This is a reviewer estimate, not an official Frigga result.

### Evidence and confidence

- Read AGENTS.md, README, product specification, architecture, database contract, implementation checklist, backend modules, frontend features and test assertions.
- Executed lints, automated unit/API/frontend tests, isolated Atlas integration tests, browser suites, production build and production dependency audits.
- Findings marked source-established describe a demonstrable code path or missing coordination. Their exact runtime scenario was not necessarily reproduced.
- A local model-validation probe confirmed schema weaknesses without any database writes.
- Existing test databases were guarded and database suites were run sequentially. No destructive tests used the main database.
- No credentials or real customer details are reproduced here.
- Scoring weights are taken from the user's supplied rubric. A public search did not locate an authoritative assessment sheet confirming those weights. Frigga's public [CodeZero workflow documentation](https://www.frigga.cloud/docs/use-cases/investigate-a-failed-deploy) describes the product but does not establish this scoring rubric.

## B. Complete feature inventory and individual ratings

**Implemented** means a usable path exists with relevant evidence, not exhaustive correctness. **Partial** means a material behavior or integrity gap remains. **Unverified** refers to a specific scenario lacking runtime evidence. All endpoints below are prefixed with `/api/v1`. Model names refer to `server/src/modules/models.js`.

### 1. Authentication and authorization — implemented, 8/10

**Purpose and implementation.** Establish identity and isolate business operations and personal records. Frontend `features/auth/auth-page.jsx`, `auth-form.jsx`, `auth-schema.js`, `auth-hooks.js` and `App.jsx` use `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` in `modules/identity.js`. User stores normalized unique email, password hash, role, active flag and ledgerVersion.

**Rules and strengths.** Application hashing uses bcrypt cost 12. JWT verification explicitly restricts the expected algorithm. Cookies are HttpOnly, SameSite=Lax and Secure in production. Writes require the configured Origin, auth routes are rate-limited and every protected request reloads the active user. Registration rejects client-supplied roles. Owner routes and resource ownership are enforced in the API.

**Limitations and improvement.** Logout clears the cookie without revoking a copied token; this is documented. Path-based query keys depend on cache clearing. Add expiry/deactivation and cross-tab account-switch tests. Full server-side token revocation is optional for this local MVP.

### 2. Business configuration — implemented, 8/10

**Purpose and implementation.** Configure one business through `settings/settings-page.jsx`, `business-form.jsx`, `settings-hooks.js` and `settings-constants.js`. `GET/PATCH /business/settings` in identity.js reads/writes Business.

**Rules and strengths.** Strict owner-only writes validate IANA timezone, operating days, weekly/monthly billing and manual/automatic confirmation. Bills retain their original timezone and boundaries.

**Limitations and improvement.** No revision check protects simultaneous owner settings edits. Changing timezone leaves existing absolute menu instants intact. Changing billing cycle can cause overlap conflicts with finalized bills. Explain the consequences and preview valid next billing boundaries. Concurrent settings revision protection is a small follow-up.

### 3. Customer registration and invitations — implemented, 8/10

**Purpose and implementation.** Admit known customers. AuthForm and `customers/customers-page.jsx` use `POST /auth/register`, `POST /business/invite/rotate`, `GET /customers`, `PATCH /customers/:id`; User and Business hold identity and invite hash.

**Rules and strengths.** Random invite secret, hash-only storage, unique email, forced CUSTOMER role, active-state management and customer cache clearing. Invite is returned only when rotated.

**Limitations and improvement.** Shared invite is reusable until rotation, without expiry or individual binding. That fits the selected MVP. Directory is unpaginated. Add rotation-invalidates-old-code coverage and clearly document the reusable-code lifecycle. Per-customer expiring invitations are optional.

### 4. Meal sessions and plate variants — implemented, 7.5/10

**Purpose and implementation.** Configure service windows and plate prices. `settings/config-list.jsx` uses `GET/POST/PATCH /meal-sessions` and `/meal-variants` in identity.js. MealSession and MealVariant provide active configurations; Menu snapshots prices.

**Rules and strengths.** Active flags archive records. Sessions require start < cutoff <= end. Prices are bounded nonnegative integer paise. Names have unique indexes.

**Limitations and improvement.** Name uniqueness is case-sensitive. Archiving a variant makes `menuInput` reject it even in an otherwise unchanged existing-menu edit. Preserve unchanged referenced inactive selections and test archive/edit combinations. Overnight sessions are deliberately unsupported.

### 5. Menu creation, editing, publishing and copying — partial, 7/10

**Purpose and implementation.** Describe daily combos and variant dishes. `menus-page.jsx`, `menu-editor.jsx`, `offering-editor.jsx`, `menu-card.jsx`, `menu-form-utils.js`, `menu-hooks.js` use `GET/POST /menus`, `PATCH /menus/:id`, `POST /menus/:id/publish` and `/duplicate`. Menu stores window, revision and offerings with date/session uniqueness.

**Rules and strengths.** Owner-only strict writes, operating-day/window checks, stable offering IDs, validated variant pricing, independent copies and stale revision conflicts. Closing preserves publication and changes the ordering override, allowing reopening.

**Limitations and improvement.** `ensureNoOverlap` performs a read followed by an independent write. Two distinct menus can pass concurrent overlap reads and both publish. The date/session index does not prevent this. Serialize publication/window changes and test competing different-menu publication. Copy rebuilds variant prices from current configuration; explicitly explain that to the owner.

### 6. Availability and deadlines — implemented with coordination gap, 7.5/10

**Purpose and implementation.** Restrict customer ordering to the business-local current session. `orders.js` exposes shared `isOpen/currentMenus/isOrderable`; `GET /menus/current` and `/dashboard/activity` feed CurrentMenuPage and CustomerActivity. Business, Menu and MealSession participate.

**Rules and strengths.** Published menu, local current date, operating day, active session and absolute window checks. OPEN bypasses cutoff within the active window; CLOSED prevents ordering. Customer dashboard/current-menu availability shares backend logic.

**Limitations and improvement.** Menu availability is read before `Order.create`, without coordinated menu revision. Concurrent close/edit can occur between validation and insertion. Define the placement acceptance point and coordinate menu revision with order creation. The race has not been reproduced in a dedicated test here.

### 7. Customer ordering — implemented, 8/10

**Purpose and implementation.** Record one customer's meal. `orders/order-form.jsx`, `order-form-utils.js` and `order-hooks.js` submit `POST /orders`; Menu and Order supply authoritative offerings and snapshots.

**Rules and strengths.** Unique customer/date/session index, quantities 1–100, at most 50 distinct lines, pairing validation, explicit price assent, instructions, creator/source and confirmation mode. Client totals cannot override server totals.

**Limitations and improvement.** Stale forms get conflicts without a dedicated refresh/review-price workflow. List history silently caps at 200. Preserve attempted input while offering explicit refresh/review, and add pagination.

### 8. Confirmation, modification and cancellation — partial, 7/10

**Purpose and implementation.** Coordinate changes to active meals. `orders-page.jsx`, `order-card.jsx`, `order-actions.js`, OrderForm and confirmation dialog use `PATCH /orders/:id`, `POST /orders/:id/actions`. Order stores status, revision, snapshots and one changeRequest.

**Rules and strengths.** Compare-and-set revisions, valid transitions, terminal record protection, manual reconfirmation after edit and pending after-cutoff requests with owner approval/rejection. A proposed price is customer-submitted assent, revalidated server-side.

**Limitations and improvement.** Each new request replaces the previous resolved request. Status history does not retain all prior proposals/reasons/decisions. Append immutable request history. Removing a historical offering from the editor removes its only fallback choice until reopening; retain original fallback choices throughout editing.

### 9. Manual orders and acknowledgement — implemented, 8.5/10

**Purpose and implementation.** Reconcile verbal/past meals through owner CurrentMenuPage and OrderCard acknowledgement. `POST /orders` creates OWNER source with PENDING acknowledgement; actions and bill generation involve Order/User.

**Rules and strengths.** Customer ownership for ACCEPT/DECLINE; owner cannot fulfil unacknowledged manual meals; declined meals become cancelled and nonbillable. Acknowledgement/fulfilment coordinate with financial serialization.

**Limitations and improvement.** Published future menus can receive owner orders, and fulfilment lacks a service-time check. Clarify whether advance fulfilment is intended. Historical entry requires a published menu, as the README demo explains. Test the future-date policy explicitly.

### 10. Kitchen preparation — implemented, 8/10

**Purpose and implementation.** Consolidate confirmed quantities. `orders/preparation-page.jsx` uses owner-only `GET /orders/preparation`, filtered by date/session, from Order snapshots.

**Rules and strengths.** Groups confirmed lines by session/dish/variant; placed/cancelled/rejected do not enter preparation totals. Orders expose instructions and fulfilment actions.

**Limitations and improvement.** Owner preparation does not poll external changes. Grouping by readable names can merge different IDs with identical labels. Confirmed pending-acknowledgement manual orders count towards preparation, a reasonable operational choice requiring clear status. Group internally by IDs and retain readable labels.

### 11. Meal history calendar — implemented, 8/10

**Purpose and implementation.** Daily shared meal evidence. `calendar-page.jsx`, `month-calendar.jsx`, `day-details.jsx`, `calendar-hooks.js`, `calendar-utils.js` use `GET /orders/calendar`, joining Order snapshots and approved Adjustment records.

**Rules and strengths.** Month navigation, day selection, customer filter, item quantities/prices/status, eligible fulfilled-only charges, separate corrections and net amount, scoped reads and empty/error/retry states.

**Limitations and improvement.** Month fetch is unbounded by customer count; server filters adjustments repeatedly per order and does not join them in a read snapshot. Navigation is unbounded while API years are 2000–2100. Quantity grouping uses a normal object keyed by configurable variant names, allowing inherited-key collisions such as constructor. Use Map/null-prototype grouping, bound navigation and aggregate corrections once.

### 12. Weekly and monthly billing — partial, 7.5/10

**Purpose and implementation.** Finalize eligible charges once. `billing-page.jsx`, `generate-bill-form.jsx`, `bill-card.jsx`, `billing-hooks.js` use `POST /bills/generate` in finance.js. Bill, Order, Adjustment and User participate.

**Rules and strengths.** Monthly/Monday–Sunday periods use local service dates; only closed periods finalize. Same-period retries return the original bill. Transactions serialize customer ledger changes, reject overlaps, check assigned counts, attach corrections and roll back failure.

**Limitations and improvement.** There is no requirement that a new bill follows the latest finalized period. A late meal may be assigned to a previously unbilled earlier week after a later week was finalized. Only overlap and serviceDate < end are checked. Single charging is protected, but documented subsequent-period chronology is not. Define monotonic finalization/late routing and add the backdated-period regression. Full weekly acceptance is less extensive than monthly coverage.

### 13. Historical prices — implemented, 8.5/10

**Purpose and implementation.** Retain agreed prices as menus evolve. `orders.js:70–84` snapshots names/prices; unchanged lines keep original values. Order.items/revisionHistory and Bill.orderLines preserve history. Frontend utilities retain original agreed inputs.

**Rules and strengths.** Server-derived prices and amounts, unchanged-line preservation, current-price assent for changed lines, fulfilled-record protection. Local helper probe confirmed original price retention.

**Limitations and improvement.** Mixed schemas and non-immutable model fields make application services the principal integrity boundary. Add typed subdocuments and explicit monetary invariant validation without deleting old records.

### 14. Ledgers and outstanding — implemented, 8.5/10

**Purpose and implementation.** Shared account position. Balance/MetricGrid, bill cards and `GET /ledger`, `/bills`, `/bills/:id` derive Bill/Adjustment/Payment balances.

**Rules and strengths.** Finalized charges + approved corrections − verified payments; opening balance is informational; unbilled eligible charges are separate. Read transactions protect a consistent financial snapshot.

**Limitations and improvement.** Whole account histories are loaded, repeated arrays filtered per bill, no paginated bill list. Dashboard operational data and recent payments are read separately from ledger snapshot. Add targeted indexes/aggregation and bounded record navigation.

### 15. Partial payment recording and verification — implemented, 8/10

**Purpose and implementation.** Record externally received cash/UPI. `payment-form.jsx`, `review-cards.jsx` use `GET/POST /payments`, `POST /payments/:id/verify` and `/reject`. Payment links one customer/bill.

**Rules and strengths.** Positive integer amount, required UPI reference, future-date rejection, customer pending state, owner verification through the same service, partial settlement, overpayment checks and serialized one-time review.

**Limitations and improvement.** Creation has no idempotency key. Retried POST creates another payment ID; owner duplicates may both verify if balance permits. Exactly-once review of one ID does not deduplicate one receipt entered twice. Add scoped creation idempotency while allowing genuinely separate same-amount cash receipts.

### 16. Disputes and corrections — implemented, 8.5/10

**Purpose and implementation.** Correct a meal without overwriting its evidence. OrderCard and billing review cards use `GET/POST /adjustments`, `POST /adjustments/:id/resolve` and `/reject`. Adjustment links Order and eventual Bill.

**Rules and strengths.** Eligible fulfilled customer-owned order, one open dispute via partial unique index, negative approved correction, cumulative reduction bound, no negative bill due, preserved original lines and transactionally attached pre-bill adjustments.

**Limitations and improvement.** Owner review card lacks exact original meal/date/items, complicating correct decisions. Add linked meal context. Reduction-only correction fits the approved MVP; credits/refunds are excluded.

### 17. Owner/customer dashboards — implemented, 8/10

**Purpose and implementation.** Operational and financial overview through dashboard-page, dashboard-sections/hooks and `GET /dashboard`, `/dashboard/activity`.

**Rules and strengths.** Real counts, confirmed preparation, active customers, bill/payment summaries, customer active orders across dates, local-day summaries. Dedicated activity route avoids repeated financial snapshot reads during polling.

**Limitations and improvement.** Owner dashboard and customer financial summary do not receive the same live updates as customer activity. Add explicit refresh/last-updated indicators or narrowly targeted polling where required.

### 18. Cross-session synchronization — partial, 7/10

**Purpose and implementation.** Reflect owner changes in customer pages. `api/query-hooks.js` polls current menus, customer orders and activity every 10 seconds while visible and refetches on mount/focus. Mutations invalidate the local cache.

**Strengths.** Timer/focus tests verify publish/close/status updates. Availability calculation is shared server-side.

**Limitations and improvement.** Ledger, calendar and owner preparation/dashboard are not universally live. Login/logout does not broadcast across tabs; path-only keys depend on local cache clearing. Clarify freshness and test account switching across tabs. WebSockets are unnecessary at this scale.

### Deliberately excluded features

Delivery, marketplace, online payment processing, subscriptions, multi-tenancy, ingredient inventory and public hosting are out of approved scope. PDF/CSV, capacity, scheduling and richer analytics are P1. Their absence does not reduce this evaluation's scores.

## C. Frontend component and architecture assessment

**Rating 8/10.** The refactored structure is proportionate and substantially separates page composition from behavior.

| Directory | Components and responsibilities |
|---|---|
| Entry | main.jsx provides router/query providers; App.jsx declares protected and role-specific routes. All features are eagerly imported. |
| layouts | role-layouts.jsx composes sidebar/account/topbar; navigation.js contains owner/customer link sets. |
| features/auth | AuthPage, AuthForm, auth-schema and session/authenticate/logout hooks. Cache clearing is explicit. |
| features/settings | SettingsPage, BusinessForm, ConfigList/ConfigForm, named hooks and day/cycle/session constants. |
| features/customers | CustomersPage composes invitation and directory; CustomerSelect is reused across features. |
| features/menus | Management/current pages, MenuCard, MenuEditor, OfferingEditor, VariantOptions, initialization/payload utilities and hooks. |
| features/orders | OrdersPage, PreparationPage, OrderCard/OrderActions/ChangeRequest, OrderForm/OrderItem, permissions/constants and payload hooks/utilities. |
| features/calendar | CalendarPage coordinates state/query; MonthCalendar/CalendarDay render dates; DayDetails composes financial metrics and original OrderCard. |
| features/dashboard | DashboardPage composes DashboardToday, CustomerActivity, DashboardPreparation and RecentFinance; hooks separate activity polling. |
| features/billing | BillingPage, GenerateBillForm, BillCard/lines/amounts, PaymentForm, PaymentCard/Review, DisputeCard/Review and named hooks. |
| components/ui | Button, Radix Select and modal confirmation. |
| components/shared | Field, Card/PageTitle, Feedback/Pending/Empty/ActionError, Status, MetricGrid/Balance and DataRow/Items. |
| api | request.js handles credentialed HTTP/envelope/ApiError; query-hooks centralizes cache/poll/invalidation. |
| lib | Date/time conversion, currency/label formatting and class-name utility. |

### Quality findings

- Components own local form/display state. Feature hooks define endpoint/method/payload. Pages largely compose features. Query infrastructure preserves abort signals and foreground polling.
- Global invalidation after any write is simple and correct for the local scope, but refetches more active queries than necessary.
- Authentication uses React Hook Form/Zod with field errors. Other forms mostly use native required/min/step constraints and server errors, creating a less uniform validation experience.
- API errors are centralized, but raw fetch/network errors do not become a normalized friendly ApiError.
- Radix dropdowns and native modal dialog have labels, focus behavior and keyboard support. Feedback supplies loading/error/success semantics. A complete screen-reader, zoom and contrast audit has not been established.
- Calendar day buttons work with focus/selection labels, but lack a full arrow-key calendar-grid model. This is an accessibility improvement rather than absence of keyboard access.
- DataRow is a shared responsive visual list row. There is no semantic HTML table abstraction in the current design, so introducing one purely for architecture would be unnecessary.
- Global CSS retains a shared design system but combines tokens, primitives, layout and features. Manageable currently; future feature changes should avoid broad selector side effects.
- No individual frontend component warrants another broad decomposition. The larger maintainability problem is backend domain logic in dense routers.
- Production JS is **587.21 kB minified / 183.02 kB gzip** and emits the >500 kB Vite warning. Lazy route loading is a useful optional improvement.

## D. Backend module and API assessment

**Rating 7/10.** The compact backend is functional, but documentation overstates its separation into controllers/services.

| Module | Responsibility | Quality and weakness |
|---|---|---|
| app.js | Express factory, Helmet, 32 KB JSON, health, module mount and errors | Testable without listening; without config registers only health, so foundation tests alone do not exercise authorization. |
| server.js | Env, database startup, localhost listen, shutdown | Fails on startup issues and avoids logging connection secrets; no separate readiness check or forced shutdown timeout. |
| config/env.js | Zod config and key-only error messages | Validates timezone/origin/key length. Mongo URI validation checks scheme, not explicit app database. |
| config/database.js | Connect, topology check and model initialization | Rejects unsupported transaction topology and initializes indexes; no migration mechanism for changed index definitions. |
| modules/identity.js | Identity, invites, business, customers, sessions/variants | Good strict input/roles, but many unrelated routes and direct model writes in one file. |
| modules/orders.js | Menu/price/window logic, ordering, state actions, preparation, calendar | Snapshot/revision helpers are valuable; roughly 237 dense lines mix routes and business rules. Nonatomic menu coordination. |
| modules/finance.js | Periods, balances, billing, payments, disputes, dashboards | Shared financial guard/calculation is strong; roughly 202 dense lines mix services/controllers and whole-history reads. |
| modules/models.js | Nine models and indexes | Compact, but Mixed subdocuments and plain lifecycle strings weaken the persistence contract. |
| modules/common.js | Input/scoping/ID/date/error and customer transaction helper | Reuses guard consistently; broad INVALID_REQUEST/CONFLICT codes limit actionable errors. |
| middleware/errors.js | Safe consistent errors | Handles Zod/duplicate/body errors. Unexpected 500s have no safe server-side diagnostic logging. |
| scripts/setup-owner.js | Local transactional owner setup | Environment credentials, second-owner refusal and unique owner index. Invalid setup credentials throw raw Zod stack. |

Private modules follow identityRoutes authentication middleware. Scoped ID lookups typically include authenticated ownership. Express 5 async error propagation fits the implementation.

The proposed GET /customers/:id is absent; list and active-state update suffice for the existing UI. Histories are bounded without page/cursor metadata. A focused order/billing service extraction would help testing without needing empty pass-through layers.

## E. Database design assessment

**Rating 7/10.** Snapshot duplication is intentional historical evidence and should be retained.

| Model | Present constraints | Gaps |
|---|---|---|
| User | Unique email; partial unique OWNER role; ledgerVersion | Missing role/active lookup index described in the design. |
| Business | Unique singletonKey, settings/invite hash | Most persisted values lack schema enums/ranges. |
| MealSession | Unique name; active and local times | No normalized name or persisted time-consistency validators. |
| MealVariant | Unique name; safe integer price | Current validation stronger at API boundary than in other models. |
| Menu | Unique date/session; offerings snapshots | Mixed offerings; no publication coordination constraint. |
| Order | Unique customer/date/session; date/session/status index | Missing customer/date-desc and customer/bill/status indexes from design. Mixed item/history/request values. |
| Bill | Unique exact customer/period; line snapshots | Exact unique periods cannot enforce interval overlap; no schema immutability on lines. |
| Payment | Bill/state index; required references; nonnegative safe amount | Zero amount/invalid method/state accepted by model; customer/state/date and idempotency key absent. |
| Adjustment | Partial unique OPEN order/state | Plain state/amount properties; limited customer/date lookup indexing. |

### Financial consistency

Implemented calculations follow the approved invariant. Finalized due is original charges plus approved linked corrections minus verified linked payments. Account due sums bills; openingOutstanding is display-only. Unbilled charges include eligible unassigned meals plus approved unlinked corrections.

The transaction helper increments customer ledgerVersion before balance-changing work. Competing bills, payments and corrections therefore conflict on the same customer write. Bill allocation/linkage counts are checked. Acknowledgement/fulfilment coordinate through the same guard. Financial GETs use read snapshots. Driver/Mongoose transaction retries exist, but explicit application retry/time budgets are not configured.

Read efficiency is limited by whole-history reads and repeated arrays filtered per bill/order. Calendar retrieval is bounded by month rather than customer count. Additional indexes and grouped corrections would help without new infrastructure.

### Runtime-confirmed schema gap

A local, non-writing validation probe constructed an Order with unsupported status/acknowledgement, negative item quantity and string item price. It passed Mongoose validation. A Payment with unsupported method/state and zero amount also passed. This confirms the model contract is weaker than DATABASE_DESIGN.md implies. It is **not evidence of an HTTP validation bypass** because strict route validation rejects these inputs. Typed embedded schemas/enums would defend scripts and future service changes.

## F. Security findings

No Critical or High authentication/ownership vulnerability was demonstrated. This bounded review is not a penetration-test certification. No cryptographic attack research was performed.

| ID | Severity | Evidence | Impact and recommendation |
|---|---|---|---|
| S1 | Medium | models.js:38,46–49,58–60,65–75; local validation probe | Model writes can persist impossible lifecycle/financial records. HTTP Zod limits current exploitability. Add typed subdocuments, enums, required fields and positive payment constraints. |
| S2 | Medium | finance.js:125–135; models.js:65–69 | Payment creation retries create multiple real ledger records. A retried owner receipt can reduce due twice while balance allows. Add scoped idempotency and replay of prior result. |
| S3 | Low | orders.js:90–93,201,224–225 | Later requests overwrite prior proposal/resolution evidence, weakening auditability. Append immutable request decisions. |
| S4 | Low | app.js:11–24; client api/query-hooks.js:9–11 | Authenticated financial GET caching policy is implicit; no-store is sent only for live client queries. No actual intermediary leak demonstrated. Specify private/no-store response policy and test logout/back behavior. |

### Protective controls and limits

- Strict Zod write schemas prevent role mass assignment and arbitrary Mongo update operators.
- Password/invite hashes are deselected and publicUser returns a safe subset.
- Exact configured Origin is required for cookie-authenticated writes, including financial actions.
- JWT verification limits the algorithm and checks active accounts. Cookie expiry is configured; logout revocation limitation is documented.
- Backend prices and ownership are authoritative. Wrong-role and cross-customer tests contain real rejection assertions.
- Auth uses a shared 20-request/15-minute in-memory limiter. Multi-process limiting is outside the current one-process setup.
- npm production audits returned **zero reported advisories** for both dependency trees. This reports registry knowledge at evaluation time, not universal dependency safety.
- Environment files and browser output are ignored; tracked files contain no private environment file. Secret values were not exposed. A comprehensive historical scan of every possible secret string was not performed.
- Test guard requires a named `_test` database distinct from the main configured database name. No main-database destructive test was run.

## G. Testing and reliability assessment

### Observed checks during this evaluation

| Check | Result |
|---|---|
| Frontend lint | Passed |
| Backend lint | Passed |
| Frontend Vitest | 17 passed, 3 files |
| Backend unit/API Vitest | 15 passed, 3 files |
| Isolated Atlas integration | 2 passed, 2 files |
| Playwright | 5 passed, including full owner/customer Atlas workflow; about 1.1 minutes |
| Production build | Passed; 587.21 kB JS / 183.02 kB gzip; chunk warning |
| Client production audit | Zero advisories |
| Server production audit | Zero advisories |

Generated build/browser artifacts are ignored. Database suites ran sequentially. No application implementation, configuration or lockfiles were edited.

### Quality of assertions

The two backend integration test cases cover many behaviors. workflow.test.js contains meaningful assertions for invalid invite/role/duplicate registration, wrong-role access, cross-customer access, quantities, tampered prices, unique orders, stale revisions, acknowledgement gates, preserved snapshots, concurrent bill generation returning one ID, verified-only balances and exactly-once review.

It injects Adjustment.updateMany failure after bill creation/order assignment and confirms both rollback. It checks competing different payments against remaining balance, cumulative correction bounds, immutable original order amount, late prior-period meals, pre-bill corrections, carry-forward, manual/automatic confirmation, preparation, approved/rejected edits and cancellation.

Backend units cover timezone/month/week boundaries, cutoff overrides, pricing, Origin/rate limiting and pure activity selection with mocked data. Frontend tests click actual forms, inspect payloads, validate fields, clear account cache, exercise calendar retry and fake-timer polling. Utility tests cover retained snapshots/payloads.

ui.spec.js and dropdowns.spec.js use synthetic intercepted API responses. They establish rendering, dropdown keyboard behavior, rounded menus, modal cancellation/confirmation, mobile overflow and constructed requests. workflow.spec.js uses actual local API and guarded Atlas persistence for the full desktop owner/mobile customer flow.

### Gaps

1. One long sequential integration test stops later assertions on an early failure and is slow to diagnose.
2. No coverage report/threshold was generated. Passing counts are not coverage percentages.
3. Menu publication races, close-versus-place, backdated late routing and duplicate payment creation are not covered.
4. Weekly periods have unit/overlap coverage but less complete financial acceptance than monthly.
5. Direct schema validation has sparse tests; the read-only probe found real gaps.
6. API-intercepted UI tests accept simplified generic success payloads, so do not substitute for server correctness tests.
7. Test cleanup uses deleteMany after an initial empty check. Two processes sharing one empty test DB can both pass the check and delete each other's data. Use per-run names or an exclusive lock before parallel database CI. Evidence is server workflow.test.js:28–39 and client workflow.spec.js:26–42.
8. Browser current-day data can be timing-sensitive across UTC midnight.
9. Full accessibility, load and exhaustive financial fault-injection testing were not performed.

## H. Documentation and submission readiness

Local documentation is detailed. The README explains the problem, scope, architecture, environment keys, setup-owner command, separate dev servers, demo flow and actual screenshots. Lockfiles and scripts exist in the working tree. Payment recording is correctly distinguished from online processing.

Submission gaps materially reduce readiness.

- `git ls-files` lists only AGENTS.md, README.md and four documentation files. Application directories, lockfiles, ignore rules and screenshots are untracked. A clone of committed HEAD cannot run the application.
- Git history contains only 508e13a, 55763fa and 991c76a, with no current implementation commits.
- CodeZero activity table has three Pending rows. Assistant-generated code does not prove use of the specific extension or independent candidate verification.
- README verification paragraphs retain historical contradictions. Some say latest integration is pending; the refactor paragraph says it passed. Consolidate a current dated matrix.
- Specification/database/architecture headers still say planning/proposed/not implemented. Backend architecture tree lists separate modules/services unlike the compact actual files.
- Fresh-clone install/run was not established, because the runnable implementation is untracked. Existing working-tree test success is a narrower result.
- Test prerequisites should explicitly mention installed Google Chrome and free ports 5174/3100. Windows npm.cmd examples are accurate locally; cross-platform equivalents would help other evaluators.
- Human CodeZero evidence and independent understanding remain human-dependent. No evidence was invented.

Local documentation content merits approximately 7/10; **overall repository submission readiness is 4/10** until the runnable code is committed and evidence completed.

## I. Weighted evaluation scorecard

Weights below are supplied by the user and have not been authenticated against an official assessment sheet.

| Criterion | Maximum | Awarded now | Evidence and deductions; path to full marks |
|---|---|---|---|
| Technical skills and implementation | 25 | 21 | Complete MERN workflow, transactions, snapshots and role UI. Deduct for schema, menu race and late-period gaps. Prove/fix these boundaries for full marks. |
| Code quality and maintainability | 20 | 15 | Clear frontend features/hooks/shared UI. Backend remains dense, models weakly typed and queries/audit history need work. Improve domain boundaries and data contracts. |
| Problem-solving abilities | 15 | 12 | Acknowledgement, corrections, carry-forward and concurrency address the original problem. Chronology and retry semantics are incomplete. Demonstrate regressions and correct resolutions. |
| AI tool usage | 15 | 0 evidenced | Required genuine CodeZero activities are Pending. Credit requires candidate-supplied actual tasks, critique, independent verification and outcomes. |
| Application functionality and testing | 10 | 8 | Broad tests, real browser/API integration, competing writes and rollback. Deduct for untested concurrency/retries, weekly depth and coverage/accessibility gaps. |
| GitHub repository and documentation | 10 | 7 | Detailed prepared local docs/screenshots/commands/lockfiles. Deduct for untracked implementation, stale claims and no fresh runnable clone. Current committed HEAD alone would merit substantially less. |
| Independent understanding | 5 | Pending | Award only after interview and small supervised exercise. Source cannot establish comprehension. |
| **Total** | **100** | **63 awarded; 5 pending** | **63/95 assessable; 63–68/100 if only interview evidence changes.** |

This score values the working implementation and prepared artifacts. It must not be interpreted as confirmation that the committed repository currently satisfies submission requirements.

## J. Top engineering strengths

1. Specific workflow design connects verbal orders, acknowledgement, meal history and corrections.
2. Server-derived price snapshots preserve historical evidence.
3. Customer ledgerVersion coordinates competing financial operations.
4. Pending versus verified payments and unbilled versus finalized charges prevent common accounting mistakes.
5. Unique indexes support actual duplicate constraints.
6. Feature-based React structure and shared feedback/controls are appropriate for the scope.
7. Tests inspect competing results and transaction rollback, not just successful renders.
8. Scope remains controlled without unnecessary infrastructure.

## K. Identified bugs and technical weaknesses

| ID | Confidence | Finding and reference |
|---|---|---|
| B1 | Source-established race | Concurrent different-menu publication can defeat overlap preflight. orders.js:39–42,122–134. |
| B2 | Source-established policy gap | Earlier nonoverlapping bill can receive late meals after a later finalized period. finance.js:101–119. Single charging still protected. |
| B3 | Runtime validation probe | Invalid embedded order values/status and zero invalid-state payment pass schema validation. models.js:38–75. No HTTP bypass demonstrated. |
| B4 | Source-established retry gap | POST payment replay creates another ledger record. finance.js:125–135. |
| B5 | Source-established audit loss | New changeRequest overwrites prior resolved proposal/reason/decision. orders.js:201,224–225. |
| B6 | Source-established race | Availability/price read may become stale before order insert. orders.js:180–188. |
| B7 | Source-established edit limitation | Removing historical fallback removes ability to re-add during the same edit. order-form-utils.js:20–25; order-form.jsx:26–33. |
| B8 | Source-established navigation limit | 200-record caps lack pagination. orders.js:103,169; finance.js:124,153. |
| B9 | Source-established UI defect | Configurable variant names collide with inherited object properties in quantities. calendar-utils.js:16–23. |
| B10 | Observed build | Eager app chunk >500 kB. App.jsx imports and Vite output. |
| B11 | Observed Git state | Runnable implementation is untracked; committed clone cannot run. git ls-files/status. |
| B12 | Observed evidence gap | Genuine CodeZero activity table Pending; independent understanding unevaluated. README AI section. |
| B13 | Source-established diagnostics gap | Unexpected errors return generic 500 without safe maintainer logs. errors.js:30. |
| B14 | Source-established test race | Shared empty-check/cleanup permits competing test processes to delete each other's records. Test lifecycle references in section G. |

These findings are recommendations only. No application fix was made during this evaluation.

## L. Prioritized improvement roadmap

Complexity is qualitative. Small means a focused change/regression; medium coordinates several paths or concurrency tests. Human evidence has no reliable implementation estimate.

| Priority | Issue/evidence | Impact | Suggested solution | Complexity |
|---|---|---|---|---|
| P0 | B11, untracked application | Evaluator cannot clone/run | Review/commit implementation, lockfiles, ignores and screenshots; verify fresh clone and authorized publication | Small |
| P0 | B12, missing CodeZero evidence | Required criterion unsubstantiated | Candidate supplies 3–5 genuine activities with independent checks and outcomes | Human-dependent |
| P0 | B1, menu overlap race | Violates active-session assumption | Serialize publication/window edits with business schedule revision/guard; parallel distinct-menu regression | Medium |
| P0 | B2, backdated late billing | Incorrect documented period chronology | Monotonic finalization or explicit late routing based on finalized periods; earlier-week regression | Medium |
| P0 | B4, duplicate payment retries | Same receipt can reduce due twice | Scoped idempotency key/result replay preserving legitimate identical cash payments | Medium |
| P0 | B5, overwritten request history | Weakens reconciliation evidence | Append exact proposal/resolution snapshots, actors and reasons | Medium |
| P1 | B3, weak persisted schemas | Scripts/future code can violate invariants | Typed subdocuments/enums/required fields; validate existing records before migration | Medium |
| P1 | B6, menu close/edit versus placement | Stale accepted orders | Define linearization policy and coordinate menu revision with insertion | Medium |
| P1 | B14, shared test DB cleanup | Flaky tests/test data deletion | Per-run isolated databases or exclusive lock and run-scoped cleanup | Medium |
| P1 | B7/B9, editor and quantity grouping | Confusing edits/bad special-name counts | Preserve original fallback choices; Map/null-prototype grouping | Small |
| P1 | B8, caps and missing indexes | Older records inaccessible/queries slow | Cursor pagination, stable sort, customer/date/bill indexes | Medium |
| P1 | S4/B13, caching/diagnostics | Unclear private caching and hard debugging | Explicit authenticated cache headers; sanitized request-ID error logging | Small |
| P1 | Dispute review lacks meal context | Harder correct owner decision | Show original service date/session/items and link to bill/order | Small |
| P1 | Stale documentation and prerequisites | Misleading evaluation/reproduction | Consolidated verification table and actual backend structure; Chrome prerequisite | Small |
| P1 | Independent understanding | Candidate competence unestablished | Oral walkthrough and supervised regression/change | Human-dependent |
| P2 | B10, route bundle | Cold-load performance | Lazy-load feature pages and keep meaningful loading state | Small–medium |
| P2 | Broad invalidation/unequal freshness | Extra requests/stale screens | Targeted invalidation and explicit refresh indicators | Small–medium |
| P2 | Dense backend routers | Maintenance/testing friction | Focused order/billing services with direct domain tests | Medium |
| P2 | Accessibility evidence | Screen-reader/zoom gaps unmeasured | Representative keyboard, contrast, zoom and screen-reader audit | Medium |

P0 concerns required correctness or submission evidence. Avoid expanding approved scope to increase feature count.

## M. Technical interview questions

1. Explain finalized outstanding versus eligible unbilled charges from the actual ledger code.
2. Why is opening outstanding never added to current chargeTotalPaise? Calculate a ₹200 bill, ₹50 verified payment and ₹20 correction.
3. What does ledgerVersion serialize? Why must its increment occur inside the transaction?
4. Why does an exact-period unique bill index not prevent overlapping intervals?
5. Show the concurrent schedule defeating ensureNoOverlap.
6. Make an owner payment retry-safe while allowing two distinct identical cash receipts.
7. Why preserve unchanged line prices but request assent for changed quantities?
8. Which operations change billing eligibility, and how do they coordinate with generation?
9. Why is serviceDate a local string and cutoffAt a UTC instant?
10. What happens when timezone/billing cycle changes after bills and menus exist?
11. Show where customer registration rejects role escalation and resource reads enforce ownership.
12. Explain cookie credentials, Origin checks, JWT expiry and logout behavior.
13. What protection does an embedded schema add beyond Mixed plus API validation?
14. Which tests intercept APIs and which prove database persistence?
15. Explain precisely what the injected billing failure rolls back.
16. How would you preserve a resolved changeRequest when another arrives?
17. Demonstrate two sessions and explain polling/query invalidation/account cache behavior.
18. Explain one actual CodeZero suggestion you rejected or corrected, with evidence.
19. Add a supervised boundary regression, show its failure, implement a fix and justify it.

Independent understanding should be scored from explanations and actual problem solving, not terminology alone.

## N. Final submission readiness verdict

1. **Does Meallie satisfy the original assessment requirements?** The working tree substantially satisfies approved MERN/P0 functionality. Complete assessment compliance is not established because CodeZero evidence, committed runnable source, independent understanding and integrity fixes remain.
2. **Is it ready for submission?** Not in current Git state. It is locally demonstrable and passes broad automated checks, but committed HEAD contains documentation only.
3. **What prevents full marks?** Missing AI/interview evidence and implementation commits, concurrency/late-period/retry/audit gaps, weak schema/index enforcement and inconsistent documentation claims.
4. **Which improvements provide highest benefit?** A runnable committed repository, genuine CodeZero evidence, payment retry protection, correct late billing/menu serialization, and demonstrated understanding of ledger invariants.
5. **Continue or submit now?** Complete the focused P0 correctness/submission pass, then submit. New product features are unnecessary.

Only docs/PROJECT_EVALUATION.md is the authorized repository edit produced by this evaluation. Tests generated ignored build/browser artifacts. Results refer to the reviewed working tree and isolated test environment, not a verified published repository or fresh clone.


## O. Resolution appendix - 19 December 2026

Sections A-N above are the original evaluation, preserved as a historical snapshot. The implementation changes below were authorized by the subsequent correctness/submission request. Current commands, limits and rubric are in [SUBMISSION_READINESS.md](SUBMISSION_READINESS.md) and README. The original line references describe the pre-fix working tree.

| Finding | Current status | Evidence / remaining scope |
|---|---|---|
| B1 menu overlap race | Resolved | Shared business schedule transaction guard; competing distinct publication and published-window regression passed against Atlas |
| B2 backdated late routing | Resolved | Monotonic new-period finalization, exact replay and labelled late carry-forward; weekly/monthly regressions passed |
| B3 / S1 persisted shapes | Resolved within application model boundary | Typed embedded schemas, lifecycle enums, integer/positive constraints and arithmetic validation; direct model tests and 13-record read-only compatibility audit passed. Raw database writes remain outside this boundary |
| B4 / S2 receipt retries | Resolved for supplied request keys | Unique submitting-user/key index and transaction replay; owner concurrency, customer replay after review and distinct identical cash receipts tested. Meallie forms supply keys; legacy keyless clients retain prior behavior |
| B5 / S3 overwritten requests | Resolved prospectively | Append OPEN/decision snapshots with exact proposals, actors/reasons/dates/request IDs; successive rejected/approved regression passed. Lost pre-fix history cannot be restored |
| B6 stale placement | Resolved | Guarded availability/price validation and insert in one transaction; close/edit concurrency and failed-placement rollback tests passed |
| B7 historical editor | Resolved | Choices derive from original snapshots after quantity removal; frontend regression passed |
| B8 history caps | Partially resolved | Stable order cursors and UI loading/server filters; opt-in bill API cursors with compatible arrays. Full ledger reads and menu/payment/dispute caps deferred |
| B9 inherited name grouping | Resolved | Null-prototype quantities; constructor, __proto__ and toString regression passed |
| B10 route bundle | Deferred | Nonblocking >500 kB warning retained as requested; no bundle expansion work |
| B11 untracked implementation | Pending human action | Candidate source/lockfiles and ignores reviewed; equivalent clean install/test/build passed. No commits/push authorized or made, so committed HEAD still cannot run |
| B12 candidate evidence | Pending human action | Genuine CodeZero activities and independent interview evidence remain unverified; no evidence/marks invented |
| B13 diagnostics | Resolved | Whitelisted request-ID/method/route/category logs; error/body/query/cookie/stack omitted, unit regression passed |
| B14 test process race | Resolved | Each suite derives a unique random guarded _test database; disjoint-namespace guard test and all isolated suites passed |
| S4 sensitive caching | Resolved for response policy | All API responses private/no-store, unit assertion passed; exhaustive logout/back/cross-tab testing remains deferred |
| Dispute meal context | Resolved | Original service date/session/items/unit prices/total loaded via scoped order API; frontend and Chrome UI assertions and visual screenshot inspection passed |
| Stale documentation | Resolved for current implementation | Actual compact backend tree, concurrency rules, schema/index details, prerequisites, current verification matrix and genuine-evidence placeholders documented |

Latest checks: frontend 20 tests, backend unit/API 21, isolated Atlas 10, Chrome UI 4, both lints and production build passed. Both lockfiles installed in a clean equivalent directory; tests/build passed there. Candidate private-value/ignore and whitespace checks passed. Current complete Atlas browser workflow is **unverified**: sandbox querySrv ETIMEOUT before setup and network-enabled rerun declined. Earlier full-workflow success is historical; six original workflow captures were retained and three synthetic intercepted-API UI captures refreshed.

Updated provisional score: **72/100** (technical 24/25, quality 17/20, problem-solving 14/15, AI 0/15 unverified, functionality/testing 9/10, Git/docs 8/10, understanding 0/5 unverified). This remains an estimate using the user rubric. **Not ready for final submission** until the local browser rerun, implementation commits/publication and candidate evidence/review are completed.
