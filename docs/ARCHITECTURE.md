# Meallie — Technical Architecture

**Status:** proposed build design; validate through CodeZero before implementation.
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
    M --> CT[Controllers]
    CT --> S[Domain services]
    S --> ODM[Mongoose models]
  end
  ODM --> DB[(MongoDB Atlas)]
```

- Routes map endpoint and middleware; controllers translate HTTP to service calls; services enforce workflows, prices, authorization and calculations; models enforce persisted shape, indexes and references.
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
    DEVELOPMENT_ROADMAP.md
    CODE0_USAGE.md
  client/
    package.json
    .env.example
    src/
      api/                  # shared request client, error parsing
      components/           # shared UI + shadcn components
      features/             # auth, menus, orders, billing, dashboard
      layouts/              # owner and customer shells
      pages/owner/
      pages/customer/
      routes/               # protected routes
      hooks/
      utils/
      App.jsx
      main.jsx
  server/
    package.json
    .env.example
    src/
      config/               # validated env, db connection
      middleware/           # auth, roles, validation, errors
      modules/
        auth/
        business/
        customers/
        menus/
        orders/
        billing/
        payments/
        adjustments/
        dashboard/
      utils/                # money, date, AppError
      app.js                # Express factory, no listen
      server.js             # connect and listen; shutdown
    scripts/                # owner setup, safe demo seed
    tests/
      unit/
      integration/
```

Each feature module uses model/schema, routes, controller, service files where needed. Avoid layers that only pass arguments without value. Shared helpers have focused responsibilities; avoid circular dependencies. Favor descriptive names, small functions, explicit errors, no duplicated pricing/billing logic.

## 4. API outline (proposed routes)

All routes other than health/login/customer registration require authentication. Owner/customer-specific lists and actions use role AND ownership checks. Never trust customerId supplied by a customer.

| Method and path (relative to /api/v1) | Access / purpose |
|---|---|
| GET /health | Public, non-sensitive health |
| POST /auth/register | Public; invite-based customer registration |
| POST /auth/login, /auth/logout | Session management |
| GET /auth/me | Current account |
| GET /business/settings | Authenticated safe subset; secrets owner only |
| PATCH /business/settings | Owner |
| POST /business/invite/rotate | Owner |
| GET, POST /meal-sessions; PATCH /meal-sessions/:id | Read authenticated; write owner |
| GET, POST /meal-variants; PATCH /meal-variants/:id | Same |
| GET /customers; GET /customers/:id | Owner |
| GET /menus/current | Customer; published active menu |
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

Response convention: success { data, meta? }; failure { error: { code, message, details? } }. Statuses: 200/201 success, 400 malformed input, 401 unauthorized session, 403 forbidden, 404 absent or inaccessible resource, 409 conflict/duplicate/invalid transition, 422 validation if consistently used, 500 generic. Paginate histories; bounded page size, allowlisted filters, stable sort. Validate params/query/body and reject unexpected fields for writes. Do not expose stack traces or Mongo connection details.

## 5. Security and configuration

Proposed auth default: JWT in HttpOnly cookie, SameSite=Lax, Secure when HTTPS; use short expiry and require login again rather than adding refresh token infrastructure. Cookie-authenticated writes must enforce allowed Origin/CSRF protection. Use Vite dev proxy /api to same-origin backend (or explicit credentialed CORS with one trusted origin and enforced Origin checks). Logout clears cookie; document that stateless tokens expire rather than being server-revoked. Hash passwords and invite secrets where appropriate; never return passwordHash/invite hash. Apply auth rate limiting, Helmet, JSON body limit. Do not allow arbitrary update operators or mass assignment. Confirm account active state on protected requests. Use owner setup script with controlled credentials; no default live credentials in Git.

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

## 7. UI and server state

Owner shell: sidebar/dashboard on desktop, compact mobile navigation. Customer shell: mobile-first ordering with clear active session/cutoff, quantities, total and ledger. Shared tokens/branding but different layouts. TanStack Query keys scoped by user and filters, invalidate relevant queries after mutations, clear cache on logout. Never optimistic-update financial totals without server confirmation. Disable submit while pending; recover gracefully from 409 and refetch. Use server and client Zod validation, but server is authoritative.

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

Unit: price snapshots, lifecycle, billing boundaries, balance calculations, correction rules. Integration: real isolated Atlas test DB or compatible local replica set, auth/roles, menu/orders, duplicate index, billing generation idempotence, competing payment verification, dispute resolution. Supertest imports app factory without opening port. Test seed/cleanup isolated by database name; explicitly refuse main database. Manual: role-specific workflows, invalid input, responsive layouts and error states. Document commands and observed results, not hypothetical passes.
