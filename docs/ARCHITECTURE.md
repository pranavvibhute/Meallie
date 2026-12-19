# Meallie — Technical Architecture

**Status:** implemented architecture, reviewed 19 December 2026. Current verification and remaining submission steps are in README.
See [PROJECT_SPECIFICATION.md](PROJECT_SPECIFICATION.md) for authoritative scope.

## 1. Selected technology stack

| Layer | Technology |
|---|---|
| Language | JavaScript, ES modules |
| Client | React, Vite, React Router |
| UI | Tailwind CSS, shadcn/ui, Lucide React |
| State and forms | TanStack Query; React Hook Form + Zod |
| Charts | Recharts (only where useful; optional for simple metrics) |
| API | Node.js, Express, REST/JSON |
| Database | MongoDB Atlas, Mongoose |
| Validation and authentication | Zod, JWT, bcrypt |
| Tests | Vitest, Supertest, manual UI workflow checks |
| Tooling | Git/GitHub, CodeZero with Codex |

Use stable mutually compatible versions, pin via lockfiles and document Node version. Local execution required; public repository, not public hosting. Atlas URI supplied via environment. No unnecessary microservices, Redis, WebSockets or external payment APIs.

## 2. Modular monolith

```mermaid
flowchart LR
  O[Owner browser] --> UI
  C[Customer browser] --> UI
  subgraph Client[React / Vite]
    UI[Role-specific routes and components] --> Q[TanStack Query / API client]
  end
  Q -->|HTTP JSON| R
  subgraph Server[Express modular API]
    R[Routes] --> M[Auth, role, validation middleware]
    M --> CT[Route handlers]
    CT --> S[Domain helpers and transaction guards]
    S --> ODM[Mongoose models]
  end
  ODM --> DB[(MongoDB Atlas)]
```

- Feature routers contain HTTP handlers and focused domain helpers. Shared guards live in common.js; persisted contracts and indexes live in models.js. There are no separate controller/service directory layers.
- Frontend handles display/input, not trusted money or authorization decisions.
- Single workspace and singleton business settings; no tenant machinery. Backend still enforces customer-level resource ownership.
- Use REST with /api/v1. Synchronous request/response; no scheduler required for P0.

## 3. Repository layout

```text
meallie/
  AGENTS.md                 # future agent instructions
  README.md
  .gitignore
  docs/
    PROJECT_SPECIFICATION.md
    ARCHITECTURE.md
    DATABASE_DESIGN.md
    IMPLEMENTATION_PLAN.md
  client/
    package.json
    .env.example
    src/
      api/
        request.js          # cookie-authenticated HTTP client and ApiError
        query-hooks.js      # query cache, live refresh and mutation invalidation
      components/
        ui/                 # button, Radix select, confirmation dialog
        shared/             # panels, fields, feedback, status, data rows, metrics
      features/
        auth/               # auth page/form/schema, session and logout hooks
        settings/           # business form, session/variant configuration
        customers/          # customer directory, invitation and customer select
        menus/              # menu management, offering editor, current menu
        orders/             # order form/card, order management, preparation
        calendar/           # month grid, day details, month utilities
        dashboard/          # role-specific dashboard sections and hooks
        billing/            # bill generation, payments, disputes and ledger
      layouts/              # role shell and navigation
      lib/                  # shared formatting, business-local dates, class merging
      tests/                # frontend interactions, live refresh, feature utilities
      App.jsx               # protected routes and role-specific page composition
      main.jsx              # React, router and QueryClient providers
    tests/e2e/              # frontend-only Chrome checks and isolated full workflow
  server/
    package.json
    .env.example
    src/
      config/               # validated env, db connection
      middleware/           # errors and sanitized failure diagnostics
      modules/
        identity.js         # auth, owner/customer/configuration APIs
        orders.js           # menus, order lifecycle, preparation and calendar
        finance.js          # bills, ledger, payments, corrections, dashboards
        models.js           # typed Mongoose schemas and indexes
        common.js           # validation, ownership, schedule/ledger transactions
        pagination.js       # allowlisted stable history cursors
      utils/                # AppError
      app.js                # Express factory, no listen
      server.js             # connect and listen; shutdown
    scripts/                # owner setup and read-only record validation
    tests/
      unit/
      integration/
```

The three feature routers remain compact domain boundaries; no new infrastructure or empty layers were added. Larger service extraction remains a possible follow-up. JavaScript ES modules are used throughout.

### Frontend boundaries

Pages compose their feature components and obtain server state through named feature hooks. Components own local interaction state, including form inputs and confirmation dialogs. Shared primitives in components/ui and components/shared provide the existing Meallie styling for controls, accessible fields, feedback, status badges, list rows, itemized data and dashboard metrics. The monthly calendar separates month navigation and the date grid from the selected day details, and uses the same order card as order history.

Feature hooks define the API endpoint, method and payload for each operation. api/query-hooks.js centralizes TanStack Query setup, preserves path-based query keys and live polling behavior, and invalidates cached queries after successful writes. Authentication manages session cache clearing and navigation through auth-hooks.js. api/request.js is the shared HTTP boundary and keeps the existing cookie credentials, response format and ApiError parsing. No UI component sends its own HTTP request. Order histories use the shared infinite-query hook and a Load older orders action; filtering is applied on the server. GET /orders supports limit (1-200), cursor, customerId and status; GET /bills supports opt-in limit/cursor/customerId. Both keep data arrays and add meta.nextCursor. Default bill-list and full-ledger responses remain compatible and unpaginated.

Pure feature utilities handle menu form initialization/payloads, historical order item selection, calendar calculations and order action availability. The authentication Zod schema is located beside its form. Shared currency and timezone utilities stay in lib. The frontend performs display and input validation while the backend remains authoritative for permissions and financial invariants.

The current UI uses rounded data rows and itemized lists on small screens. DataRow, Items, MetricGrid, Balance, Status, Feedback and Field are reused without changing the existing DOM layout and CSS classes.

## 4. Implemented API outline

All routes other than health/login/customer registration require authentication. Owner/customer-specific lists and actions use role AND ownership checks. Never trust customerId supplied by a customer.

| Method and path (relative to /api/v1) | Access / purpose |
|---|---|
| GET /health | Public, non-sensitive health |
| POST /auth/register | Public; invite-based customer registration |
| POST /auth/login, /auth/logout | Session management |
| GET /auth/me | Current account |
| GET /business/settings | Authenticated safe subset; hashes excluded for both roles |
| PATCH /business/settings | Owner |
| POST /business/invite/rotate | Owner |
| GET, POST /meal-sessions; PATCH /meal-sessions/:id | Read authenticated; write owner |
| GET, POST /meal-variants; PATCH /meal-variants/:id | Same |
| GET /customers; PATCH /customers/:id | Owner |
| GET /menus/current | Authenticated; published active menus |
| GET, POST /menus; PATCH /menus/:id | Owner menu management |
| POST /menus/:id/publish; POST /menus/:id/close; POST /menus/:id/duplicate | Owner |
| GET, POST /orders | Owner all/create for customer; customer own/create for self |
| GET, PATCH /orders/:id | Scoped read; authorized pre-cutoff edit |
| POST /orders/:id/actions | Validated transition/acknowledgement/request decision |
| GET /orders/preparation | Owner; date/session groups (register before :id) |
| GET /orders/calendar?year=2026&month=12&customerId=optional | Owner: all customers or selected customer; customer: own orders only. Returns date-grouped order summaries for the requested month. |
| GET /bills; GET /bills/:id | Scoped read |
| POST /bills/generate | Owner; customer and eligible period |
| GET /ledger | Customer own; owner can specify customer |
| GET, POST /payments | Scoped list; owner record/customer submit |
| POST /payments/:id/verify; POST /payments/:id/reject | Owner |
| GET, POST /adjustments | Scoped list and customer dispute creation |
| POST /adjustments/:id/resolve; POST /adjustments/:id/reject | Owner |
| GET /dashboard | Role-specific stats |
| GET /dashboard/activity | Daily status counts, current menus and scoped active orders. Reads operational data without opening a financial snapshot. |

Response convention: success { data, meta? }; failure { error: { code, message, details? } }. Statuses: 200/201 success, 400 malformed input, 401 unauthorized session, 403 forbidden, 404 absent or inaccessible resource, 409 conflict/duplicate/invalid transition, 500 generic with requestId. Paginate histories; bounded page size, allowlisted filters, stable sort. Validate params/query/body and reject unexpected fields for writes. Do not expose stack traces or Mongo connection details.

## 5. Security and configuration

Authentication: JWT in HttpOnly cookie, SameSite=Lax, Secure when HTTPS; use short expiry and require login again rather than adding refresh token infrastructure. Cookie-authenticated writes must enforce allowed Origin/CSRF protection. Use Vite dev proxy /api to same-origin backend (or explicit credentialed CORS with one trusted origin and enforced Origin checks). Logout clears cookie; document that stateless tokens expire rather than being server-revoked. Hash passwords and invite secrets where appropriate; never return passwordHash/invite hash. Apply auth rate limiting, Helmet, JSON body limit. Do not allow arbitrary update operators or mass assignment. Confirm account active state on protected requests. Use owner setup script with controlled credentials; no default live credentials in Git.

Server environment example:
- PORT, NODE_ENV
- MONGODB_URI, TEST_MONGODB_URI (separate disposable DB)
- JWT_SECRET, JWT_EXPIRES_IN
- CLIENT_ORIGIN
- OWNER_EMAIL, OWNER_PASSWORD (setup only; do not persist in logs)
- BUSINESS_TIMEZONE (initial default Asia/Kolkata; setting authoritative after setup)

Client may use VITE_API_BASE_URL=/api/v1; no secret in VITE_* variables. Keep .env untracked; commit .env.example with placeholders. Use Atlas least-privilege DB user and appropriate network allowlist. Never run tests against production/demo user DB.

## 6. Data integrity and concurrency

Unique indexes and atomic conditional updates are authoritative, not preflight client checks. Use order revision for optimistic concurrency; stale writes receive conflict. MongoDB Atlas supports transactions on compatible deployment topology; use a session for bill creation/assignment and payment or adjustment verification when touching multiple documents. Verify topology and index initialization in Phase 0. See DB design for serialization of balance-changing operations and bill idempotence. All prices, quantities and sums are validated integers; money in paise. Preserve immutable historical snapshots. Archive instead of deleting referenced configurations.

### Schedule and placement coordination

Business.scheduleVersion is incremented inside scheduleTransaction before menu transition/window-edit reads. Competing publications therefore conflict on the same business document, retry with a fresh snapshot and recheck overlap. Settings/session/variant edits use the same guard. Order creation acquires that guard, reloads menu/configuration, validates availability and price assent, then inserts in the same transaction. Its acceptance point is the guarded availability/price validation: an order accepted before a competing close/edit commits keeps that accepted snapshot; a request validated after closure or price change is rejected. The cutoff is evaluated at this point, not at eventual response delivery. Failed insertion rolls back the guard and order together.

Financial operations keep the existing customer ledgerVersion guard. New finalized periods must start at or after the latest finalized end. Exact-period retries still return the original bill. Unassigned late meals enter the next eligible new closed period, retaining service date and price. Zero eligible meals return 409.

PaymentForm creates a UUID per submitted receipt, retains it through failed retries of the same details, and resets after success. POST /payments accepts optional idempotencyKey for backward compatibility; supplied keys are unique per submitting user. The ledger transaction returns an existing receipt before balance checks, rejects changed payload reuse and allows a new key for a distinct identical cash receipt. Legacy callers omitting the key must adopt it to gain retry safety.

Current changeRequest remains backward compatible; changeRequestHistory appends exact OPEN and decision snapshots, request IDs, actors, dates and reasons in the revision-aware update. Previously overwritten history cannot be recovered. Older still-present requests are captured on their next update; no synthetic past decisions are invented.

All /api/v1 responses use Cache-Control: private, no-store. Unexpected failures log only a generated request ID, HTTP method, route template and allowlisted category. No error message, body, cookie, stack or query string is logged. Clients receive the same safe error plus a request ID.

## 7. UI and server state

Owner shell: sidebar/dashboard on desktop, compact mobile navigation. Customer shell: mobile-first ordering with clear active session/cutoff, quantities, total and ledger. Shared tokens/branding but different layouts. TanStack Query keys use endpoint paths and filters; account changes clear cached data, invalidate relevant queries after mutations, clear cache on logout. Never optimistic-update financial totals without server confirmation. Disable submit while pending; recover gracefully from 409 and refetch. Use server and client Zod validation, but server is authoritative.

The customer dashboard activity, current-menu and order queries poll every 10 seconds while visible and refetch on mount and focus. Dashboard activity and the menu page share the server's availability check, including the business-local service date, session activity, operating days and ordering windows. The dashboard shows unresolved placed and confirmed orders across service dates and counts only today's orders in its daily summary.

### Meal history calendar

Implement a reusable responsive monthly calendar component
for both owner and customer interfaces.

- Monthly navigation and date selection.
- Date cells show order counts and billable amounts.
- Selected date opens a detailed order panel.
- Owner interface includes a customer filter.
- Use TanStack Query to retrieve and cache monthly data.
- Fetch data for the entire selected month in one request,
  rather than making separate API requests for each day.
- Invalidate calendar queries after relevant order,
  fulfilment or adjustment mutations.
- Use accessible visual indicators for order statuses.

## 8. Verification

Unit: price snapshots, lifecycle, billing boundaries, balance calculations, correction rules. Integration: real isolated Atlas test DB or compatible local replica set, auth/roles, menu/orders, duplicate index, billing generation idempotence, competing payment verification, dispute resolution. Supertest imports app factory without opening port. Each database suite allocates a random meallie_<run>_test database from a guarded TEST_MONGODB_URI template. Main-name and suffix guards remain; empty checks run before cleanup permission. Distinct processes cannot clean each other's namespaces. A test identity needs access to these disposable namespaces; keep it separate from the narrowly scoped application identity. Manual: role-specific workflows, invalid input, responsive layouts and error states. Document commands and observed results, not hypothetical passes.
