# Meallie

**Every meal accounted for.**

Meallie is a MERN meal ordering, operations and billing management application for home-based food businesses, tiffin providers, mess operators and small canteens.

> Development status: P0 workflows and the final integrity fixes are implemented in the working tree. Unit/API, isolated Atlas integration, frontend UI browser checks and clean-copy installation/build pass. The latest full Atlas browser workflow is blocked by DNS; implementation commits and candidate evidence remain pending. See the verification matrix and [submission readiness](docs/SUBMISSION_READINESS.md).

## Problem statement

Regular customers of a local home-food provider currently coordinate lunch and dinner by phone, then record individual meal consumption in spreadsheets while the provider maintains handwritten accounts. Missing entries, incorrect counts and differences between these records lead to ambiguous monthly bills and time-consuming manual reconciliation.

Meallie centralizes meal orders, preparation summaries, consumption history, bills and payments so that food providers and customers use the same transaction records. It is designed for recurring business-customer relationships, not restaurant discovery or food delivery.

## MVP features

### Business owner

- Configure meal sessions, plate variants, pricing and operating days.
- Invite and manage individual customers.
- Create and publish daily menus; manage ordering cutoffs.
- Confirm, reject and fulfil orders, record manual orders and review modification requests.
- View consolidated kitchen preparation quantities.
- Generate itemized weekly/monthly bills, verify payments and resolve disputed records.
- View operational dashboard and outstanding balances.
- Review date-wise meal activity through an interactive
  calendar with individual customer filtering.

### Customer

- Register with a business invitation and log in.
- View the current available menu and place/edit meal orders.
- Review and acknowledge manually entered meals.
- Track individual meal history, itemized bills and outstanding balances.
- Submit partial payment records and dispute incorrect fulfilled orders.
- View a monthly meal history calendar with daily order
  details, meal sessions, quantities and billable amounts.

### Engineering goals

- Role-based authorization and customer data isolation.
- Database-enforced duplicate order prevention.
- Historical price snapshots and validated order lifecycle.
- Consistent billing, verified payments and auditable corrections.

## Technology stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, React Router, Tailwind CSS, shadcn/ui |
| State and validation | TanStack Query, React Hook Form, Zod |
| Backend | Node.js, Express.js, JavaScript ES modules |
| Database | MongoDB Atlas, Mongoose |
| Authentication | JWT, bcrypt |
| Testing | Vitest, Supertest, Playwright (Chrome) |
| Development | VS Code, Git, GitHub, CodeZero + Codex |

## Architecture

Meallie uses a single-business modular monolith. The React client communicates with an Express REST API; feature routers and domain helpers implement business rules and persist documents using Mongoose. All financial calculations and access checks are performed on the backend.

```mermaid
flowchart LR
    O[Owner] --> F[React frontend]
    C[Customer] --> F
    F -->|REST API / JSON| R[Express routes]
    R --> M[Auth and validation]
    M --> S[Feature handlers and domain helpers]
    S --> D[Mongoose]
    D --> DB[(MongoDB Atlas)]
```

## Repository structure

```text
meallie/
├── AGENTS.md
├── README.md
├── docs/
│   ├── PROJECT_SPECIFICATION.md
│   ├── ARCHITECTURE.md
│   ├── DATABASE_DESIGN.md
│   └── IMPLEMENTATION_PLAN.md
├── client/
└── server/
```

- [Product specification](docs/PROJECT_SPECIFICATION.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database design](docs/DATABASE_DESIGN.md)
- [Implementation plan](docs/IMPLEMENTATION_PLAN.md)

## Local setup and running

Prerequisites are Node.js 24 (development machine uses 24.12.0 with npm 11.6.2), Git, and a MongoDB Atlas cluster. A compatible local MongoDB replica set also works. Use a database user scoped to the app database. Automated browser tests require installed Google Chrome and free ports 5174 and 3100. The test identity needs permissions for disposable meallie_<random>_test namespaces; use separate test credentials. All commands below also work on macOS/Linux by replacing npm.cmd with npm.

1. From the repository root, install dependencies for both apps from their lockfiles.

```powershell
npm.cmd --prefix server ci
npm.cmd --prefix client ci
```

2. Copy `server/.env.example` to `server/.env` and fill in the private app database URI and a randomly generated signing secret of at least 32 characters. Keep private values in the ignored file. The other server settings have defaults.

| Variable | Purpose |
|---|---|
| `PORT` | Express port, defaults to `3000` |
| `NODE_ENV` | Runtime environment, defaults to `development` |
| `MONGODB_URI` | Required MongoDB connection URI selecting `meallie` |
| `TEST_MONGODB_URI` | Required for database/browser integration tests. Explicit `_test` database URI template, distinct from the app database; suites allocate unique disposable names |
| `JWT_SECRET` | Required private signing secret (at least 32 characters) |
| `JWT_EXPIRES_IN` | Session lifetime, defaults to `8h` |
| `CLIENT_ORIGIN` | Trusted frontend origin for cookie-authenticated writes, defaults to `http://localhost:5173` |
| `BUSINESS_TIMEZONE` | Initial business timezone, defaults to `Asia/Kolkata` |
| `OWNER_EMAIL` | Initial owner email (setup only) |
| `OWNER_PASSWORD` | Initial owner password, at least 8 characters and at most 72 bytes (setup only) |

3. Configure the one-time owner credentials in the ignored server environment file, then initialize the business and owner account. If the owner already exists, this command refuses to create a second owner. Remove the setup credentials from the environment file after successful initialization.

```powershell
npm.cmd --prefix server run setup-owner
```

4. Start each app in its own terminal from the repository root.

```powershell
npm.cmd --prefix server run dev
```

```powershell
npm.cmd --prefix client run dev
```

Open `http://localhost:5173`. Vite proxies `/api` to `http://localhost:3000`. If you change the Express port, copy `client/.env.example` to `client/.env` and update `API_PROXY_TARGET`. The client defaults to `VITE_API_BASE_URL=/api/v1`. Check the connection through the Vite proxy.

```powershell
Invoke-RestMethod -Uri http://localhost:5173/api/v1/health
```

## Demonstration

Demo flow:

1. Sign in with the owner account, configure business, add meal sessions and plate variants, then create an invite from Customers.
2. Create and publish today's menu with an ordering window that includes the current time. Register the customer in a separate browser profile using the invitation, then place an order.
3. Owner confirms and fulfils it.
4. For immediate billing demonstration, create and publish a menu for a prior closed billing period, record a customer meal using Record meal, have the customer acknowledge it, and mark it fulfilled. Generate a bill from Billing & payments using a date within that closed period.
5. Customer submits a partial payment and owner verifies it.
6. Both views display consistent itemized records and outstanding amount.
7. The customer submits a dispute from My orders. The owner resolves it from Billing & payments, and both can review the original meal and correction in the meal calendar.

Customer menu availability, dashboard activity and My orders refresh every 10 seconds while their pages are visible. They also refetch when opened or when the tab becomes visible again. To see this across separate sessions, keep a customer page open while the owner publishes or closes an eligible menu, confirms an order, or marks it fulfilled.

### Screenshots

The six workflow captures below were produced by the previously passing isolated end-to-end test using a synthetic business/customer. The latest full workflow screenshot refresh is blocked by Atlas DNS; these are retained with their original provenance.

**Owner desktop**

| Operations dashboard | Kitchen preparation |
|---|---|
| ![Owner dashboard](docs/screenshots/owner-dashboard.png) | ![Kitchen preparation](docs/screenshots/owner-preparation.png) |

![Owner meal history calendar](docs/screenshots/owner-calendar.png)

**Customer mobile**

| Current menu | Itemized bill | Meal history calendar |
|---|---|---|
| ![Customer menu](docs/screenshots/customer-menu.png) | ![Customer bill](docs/screenshots/customer-bill.png) | ![Customer calendar](docs/screenshots/customer-calendar.png) |

### Current UI review captures

The following captures were refreshed on 19 December 2026 using synthetic intercepted API responses (frontend visual checks, not evidence of Atlas persistence). Both expanded dropdowns and the original-meal dispute panel were visually inspected.

| Owner settings dropdown | Customer payment dropdown |
|---|---|
| ![Owner rounded select](docs/screenshots/owner-settings-dropdown.png) | ![Customer rounded select](docs/screenshots/customer-payment-dropdown.png) |

![Owner original meal dispute review](docs/screenshots/owner-dispute-review.png)

## Testing

Run from the repository root. No test cleans application or demo data. TEST_MONGODB_URI must explicitly select a different database ending in _test; each database suite creates its own random meallie_<run>_test namespace and checks it is empty before permitting cleanup. Keep the application identity restricted to its own database and use a test identity with access to disposable namespaces. Run database/browser suites sequentially for easy diagnosis. No private environment file is copied into the clean-install check.

```powershell
npm.cmd --prefix server run lint
npm.cmd --prefix client run lint
npm.cmd --prefix server run test:unit
npm.cmd --prefix client test
npm.cmd --prefix server run test:integration
npm.cmd --prefix client run test:ui
npm.cmd --prefix client run test:e2e
npm.cmd --prefix client run build
npm.cmd --prefix server run check:data
git diff --check
```

The read-only check:data command validates existing application records without saving, deleting or creating indexes. It prints only model counts and invalid field paths. Server test runs unit then integration suites. Frontend interaction tests and test:ui use synthetic intercepted responses; test:e2e additionally exercises actual APIs and isolated Atlas persistence in separate owner desktop/customer mobile contexts. Tests validate permissions, authoritative snapshots, acknowledgement, corrections, concurrency and rollback.

### Latest verification - 19 December 2026

| Command/check | Observed result |
|---|---|
| Client/server lint | Passed |
| Client test | 20 tests, 3 files passed |
| Server test:unit | 21 tests, 4 files passed |
| Server test:integration | 10 tests, 3 files passed against isolated Atlas |
| Client test:ui | 4 passed; owner/customer layouts, keyboard dropdowns, confirmation dialogs, original dispute meal, mobile overflow |
| Client test:e2e | Four UI tests passed; full workflow failed before setup at Atlas querySrv ETIMEOUT. Network-enabled rerun was declined; latest full workflow remains unverified |
| Client build | Passed; 589.85 kB JS / 183.79 kB gzip, existing nonblocking chunk-size warning |
| Server check:data | Passed read-only audit: 13 existing records, zero validation errors. Network-enabled run was required |
| Equivalent clean directory | Both npm ci --offline installs passed; all 20 client and 21 server unit/API tests plus production build passed without copied env/node_modules |
| Submission review | Configured private values absent from candidate text files; environment/dependency/build/browser output correctly ignored; final whitespace check recorded in submission report |

New Atlas regressions cover competing distinct publications/window edits; close/edit versus placement; failed-placement rollback; monthly/weekly monotonic finalization and late carry-forward; concurrent owner receipt replay, customer replay after verification and distinct same-amount receipts; full successive request decisions; stable scoped order/bill cursors. Existing integration assertions retain wrong-role/cross-customer rejection, historical prices, verified-only balances and injected financial rollback. Owner/customer balances matched after payments and late billing.

To complete the blocked current end-to-end check, run the following locally with Atlas access and Chrome. It refreshes the six existing synthetic workflow screenshots only after reaching those screens:

```powershell
$env:MEALLIE_CAPTURE_SCREENSHOTS='1'
npm.cmd --prefix client run test:e2e -- tests/e2e/workflow.spec.js
```

Earlier full workflow acceptance passed before this correctness pass, demonstrating INR 130 outstanding after a INR 200 bill, INR 50 verified payment and INR 20 correction, with INR 200 separately unbilled. That historical result is not claimed as a pass for the latest full browser workflow.

## AI development experience — CodeZero

The assessment requires documenting 3–5 specific activities where the Frigga CodeZero VS Code extension helped during development. CodeZero is intended to be used with the Codex provider.

**No completed activities are claimed yet.** Record the genuine tasks directly in this README after they occur; there is no separate AI usage file.

| Actual activity | How CodeZero helped | What I independently verified | Final outcome / evidence |
|---|---|---|---|
| Pending | Pending | Pending | Pending |
| Pending | Pending | Pending | Pending |
| Pending | Pending | Pending | Pending |

Add up to two additional actual activities if useful. Potential tasks: implementation planning, menu/order API development, billing debugging, security review and automated test writing. Only report tasks performed through CodeZero and real verification results. Link actual commits/screenshots if available.

## Scope and limitations

- One independent food business per deployment; owner and customers only.
- Pickup or on-premises consumption. No rider tracking, marketplace, online payment gateway or prepaid subscriptions.
- Payments are recorded and verified within the application, not processed by a gateway.
- P1 features such as PDF/CSV export, automated scheduled billing and capacity limits are optional and not claimed as implemented.
- Local execution is the assessment target; public application deployment is not required.

- A cancelled or rejected order is terminal for that customer/date/session. Late eligible orders are included in a subsequent closed-period bill and marked as prior-period lines. Corrections cannot create credit or refund balances.
- Billing periods are monthly or Monday–Sunday weekly, and only closed periods may be finalized. Prior outstanding is informational and never recharged.
- Cookie sessions expire without server-side token revocation. No overnight meal windows. Orders now have stable cursor pagination and server-side filtering; bills accept optional cursor pagination. The full account ledger remains unbounded for authoritative totals. Menu/payment/dispute recent lists remain capped at 200; broader financial aggregation is deferred.
- New bill periods must follow the latest finalized period; exact existing periods replay and late meals carry forward. Supplied payment UUIDs make retries safe; legacy API callers omitting idempotencyKey retain previous behavior. Form retry keys persist while the form is mounted, not across browser restarts.
- The full current browser workflow needs the local rerun above. CodeZero evidence, independent author understanding and application commits/publication require human completion.

## Author

Pranav D. Vibhute
