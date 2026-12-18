# Meallie — Repository agent instructions

## Mission

Build a small, functional, maintainable MERN application for the Frigga Cloud software developer internship assessment. Meallie solves discrepancies in daily meal orders and periodic billing for a single independent home-food business. Deliver a working end-to-end application efficiently; do not turn it into a commercial SaaS platform.

## Read first

Before changing code, inspect the existing repository and read:

1. [Product specification](docs/PROJECT_SPECIFICATION.md): authoritative approved functionality and scope.
2. [Architecture](docs/ARCHITECTURE.md): selected stack, structure, APIs and security conventions.
3. [Database design](docs/DATABASE_DESIGN.md): collections, invariants and concurrency rules.
4. [Implementation plan](docs/IMPLEMENTATION_PLAN.md): executable, ordered P0 tasks and acceptance checks.

The implementation plan supersedes DEVELOPMENT_ROADMAP.md as the execution guide. Older roadmap timings are solely personal estimates; do not use them as implementation durations. CODE0_USAGE.md is not required; the human developer will record actual AI usage in README instead. Do not create these old documents or block because they are absent.

If documents diverge, prefer the latest explicit human instruction, then the product specification for scope, then the architecture/database design for implementation defaults and the implementation plan for ordering. Report material contradictions; resolve low-risk details using the simplest consistent choice and disclose them.

## Working method

- Inspect existing files and tools before writing. Reuse valid work; never rebuild unnecessarily.
- For an implementation request, summarize a short actionable plan and execute it within the user's authorized scope. Respect CodeZero's plan/approval mode. Do not repeatedly request the same approvals or stop after merely describing implementation.
- Work through related tasks as vertical slices, with usable frontend, API, persistence and tests. Continue to the next requested tasks while unblocked; no artificial pauses or time budgets.
- Build P0 first. Defer P1 unless all core acceptance checks pass and the human explicitly chooses it. Do not add marketplace, multi-tenancy, online payments, delivery, prepaid subscriptions or public deployment.
- Ask only if missing information prevents safe progress or materially changes scope, data integrity or security. Prefer reversible, conventional defaults for ordinary implementation details.
- Use real MongoDB persistence and real APIs; never substitute hardcoded/mock production data. Synthetic data is for demo and tests only.
- Do not claim success without checking actual results. Update implementation checkboxes only after their requirements are verified; mark blocked or untested tasks explicitly.

## Technical conventions

- JavaScript ES modules; React + Vite, React Router, Tailwind CSS + shadcn/ui, TanStack Query, React Hook Form + Zod; Express + Node.js, MongoDB Atlas + Mongoose, JWT + bcrypt, Vitest + Supertest. Use Recharts and Lucide React where useful.
- Modular monolith with `client/` and `server/`. Group backend features into routes, validation, controllers, services and models as justified; no empty boilerplate layers, microservices or unnecessary dependencies.
- Use `/api/v1`, require server-side input validation, consistent error responses and explicit role/resource ownership authorization. Keep controllers lean and domain rules in services.
- Keep UI components reusable, responsive and accessible. Owner: operations dashboard; customer: friendly mobile-first menu and ledger. Use a shared Meallie identity, warm cream/forest green/terracotta as a starting point. Show loading, empty and failure states. Avoid unnecessary decorative UI.
- Keep dependency lockfiles, environment examples and reproducible scripts. Pin compatible versions; do not add libraries without a purpose.

## Non-negotiable business and integrity rules

- Single business, owner/customer roles, invitation-based customer registration; no public owner creation or client-supplied role.
- One order per customer/service date/meal session, enforced by a compound unique index. Reject stale revisions or invalid transitions with conflict responses.
- Prices and item names are server-calculated, validated and snapshotted in historical orders. Money is integer paise, not floating point.
- Bill only fulfilled orders with the necessary customer acknowledgement. No duplicate billing. Weekly/monthly boundaries use business timezone. Preserve original order date and price.
- Finalized outstanding = assigned order charges + approved corrections - verified payments. Prior balances shown as carry-forward must not be added again to new charges. Display unbilled fulfilled amounts separately.
- Verify payment exactly once; partial payments allowed, no negative balances/overpayments. Preserve fulfilled orders and finalized lines; disputes use auditable adjustment records.
- Use MongoDB transactions and conditional writes for multi-record financial operations; serialize competing balance changes as specified in database design. Never silently downgrade to unsafe writes if the database topology is incompatible.

## Security and safety

- Secrets belong in ignored environment files. Never log, commit, expose or invent Atlas credentials, JWT secrets, payment references or real customer identities.
- Hash passwords and invite secrets as appropriate. Protect cookie-authenticated writes, rate-limit auth routes, validate inputs and enforce backend authorization even if frontend routes are protected.
- Do not use main or demo databases for destructive tests. Require isolated test database and explicit guards for cleanup. Never drop existing user data to solve a migration.
- Do not automatically push, publish, deploy, overwrite user changes or perform destructive Git operations without the user's instruction.

## Verification and completion

- Run applicable lint, unit/API integration tests and frontend build; verify end-to-end flows in browser/manual checks where available. Do not disable tests or security checks to make a build pass.
- Ensure owner and customer see the same correct balance after bill generation, partial payment and a correction. Check duplicates, price changes, wrong-role access, invalid status transitions and failed operations.
- At completion of each requested slice report changed components, tests actually run and results, known limitations and next concrete task. Keep summaries concise and avoid restating the whole specification.
- Keep README accurate as code evolves: update actual run commands, env keys, features, architecture and tests. Add actual screenshots and known limitations before submission. Leave AI-use evidence unfilled until the human supplies or verifies real CodeZero activities. Never fabricate prompts, results, screenshots, commits or independent verification.
