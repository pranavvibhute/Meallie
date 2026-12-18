# Meallie

**Every meal accounted for.**

Meallie is a MERN meal ordering, operations and billing management application for home-based food businesses, tiffin providers, mess operators and small canteens.

> Development status: project specification prepared; implementation and testing are pending. Features, commands and screenshots must be updated to reflect the actual repository before submission.

## Problem statement

Regular customers of a local home-food provider currently coordinate lunch and dinner by phone, then record individual meal consumption in spreadsheets while the provider maintains handwritten accounts. Missing entries, incorrect counts and differences between these records lead to ambiguous monthly bills and time-consuming manual reconciliation.

Meallie centralizes meal orders, preparation summaries, consumption history, bills and payments so that food providers and customers use the same transaction records. It is designed for recurring business-customer relationships, not restaurant discovery or food delivery.

## Intended MVP features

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
| Testing | Vitest, Supertest, manual workflow verification |
| Development | VS Code, Git, GitHub, CodeZero + Codex |

## Architecture

Meallie uses a single-business modular monolith. The React client communicates with an Express REST API; feature services implement business rules and persist documents using Mongoose. All financial calculations and access checks are performed on the backend.

```mermaid
flowchart LR
    O[Owner] --> F[React frontend]
    C[Customer] --> F
    F -->|REST API / JSON| R[Express routes]
    R --> M[Auth and validation]
    M --> S[Controllers and domain services]
    S --> D[Mongoose]
    D --> DB[(MongoDB Atlas)]
```

## Repository structure (planned)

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

**Proposed setup; exact commands and scripts must be verified against the finished implementation.**

Prerequisites: compatible Node.js LTS (record tested version here), npm, Git, MongoDB Atlas cluster and a database user with appropriate permissions.

1. Clone the public repository (insert actual URL once published), then open the project directory.
2. Install dependencies in each application:

```bash
cd server
npm install
cd ../client
npm install
cd ..
```

3. Copy each app's `.env.example` to `.env` when the examples exist. Set your own Atlas URI and secrets; do not commit environment files.

Expected server configuration (confirm actual example):

| Variable | Purpose |
|---|---|
| PORT | Express local port |
| NODE_ENV | Runtime environment |
| MONGODB_URI | MongoDB Atlas app database URI |
| TEST_MONGODB_URI | Separate disposable integration-test database |
| JWT_SECRET | Strong private signing secret |
| JWT_EXPIRES_IN | Session expiry |
| CLIENT_ORIGIN | Trusted frontend origin |
| OWNER_EMAIL / OWNER_PASSWORD | Secure initial owner setup only |
| BUSINESS_TIMEZONE | Initial business timezone |

Expected client configuration: `VITE_API_BASE_URL=/api/v1` using local Vite proxy. Use the actual documented environment variables.

4. Run the owner bootstrap script (planned `npm run setup:owner` in server; replace if implementation uses another name). Never commit a live default password.

5. Start server and client in separate terminals (planned scripts):

```bash
# Terminal 1
cd server
npm run dev
```

```bash
# Terminal 2
cd client
npm run dev
```

Open the URL printed by Vite (typically http://localhost:5173). Document actual server port, health URL, setup script and synthetic demo instructions after verifying locally.

## Demonstration

Intended demo flow:

1. Owner configures business and creates an invite.
2. Customer registers, views today's menu and places an order.
3. Owner confirms and fulfils it.
4. Owner generates a bill for an eligible billing period.
5. Customer submits a partial payment and owner verifies it.
6. Both views display consistent itemized records and outstanding amount.
7. A disputed fulfilled meal can be reviewed and corrected without deleting the original record.

**Screenshots/demo:** pending implementation. Add actual owner dashboard, customer menu, order management and bill/payment screenshots (or short demo video link) here. Use synthetic data and conceal secrets.

## Testing

Planned: automated backend unit and API integration tests, plus manual end-to-end checks. Key cases include duplicate orders, status transitions, historical pricing, role restrictions, duplicate bill generation, pending/verified partial payments and correction integrity.

Expected commands (verify exact scripts when implemented):

```bash
cd server
npm test
```

```bash
cd client
npm run build
```

**Actual test results:** not run. Replace this statement with the actual commands, test counts/results and known failures after implementation. Tests must use an isolated database, never the main database.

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

Update this section with actual implementation limitations before submission.

## Author

Pranav D. Vibhute

Software developer internship assessment — Frigga Cloud Labs.
