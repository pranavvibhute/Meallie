# Meallie — Project Specification

**Tagline:** Every meal accounted for.  
**Status:** v1.0 approved scope; P0 implemented in the working tree (verification and submission status in README)

## 1. Problem and proposed solution

A local home-food provider takes lunch and dinner orders by phone. Customers choose dishes and full or half plates, then independently record consumption in spreadsheets while the provider records quantities on paper. Forgotten entries, duplicate or incorrect counts and discrepancies at month-end lead to time-consuming, ambiguous bills. This is a genuine problem encountered by the project author and friends.

Meallie offers configurable daily menus, individual customer orders, kitchen preparation summaries, a shared meal history and periodic billing. The owner and customer use the same authoritative transaction records. The goal is operational simplicity and financial transparency, not restaurant discovery or delivery logistics.

## 2. Scope and users

One deployment serves **one independent food business**. Any home-food business, mess, tiffin service or small canteen can configure it. One customer account belongs to that business; no marketplace, multi-tenant workspaces, staff role or platform administrator. Meals are picked up or consumed on-site. Individual customers have separate orders and balances, even when friends eat together.

| Role | Permissions |
|---|---|
| Owner | Configure business, invite/manage customers, publish menus, create orders for customers, confirm/fulfil orders, review changes and disputes, generate bills, record/verify payments, view business dashboard |
| Customer | Join with invite code/link, view published current menu, place/edit own orders, view own meal history and bills, submit payment records, acknowledge manual records and raise disputes |

## 3. Delivery priorities

P0 = required assessment MVP. P1 = selected product features that may be deferred until P0 is working and tested; do not silently represent them as implemented. Earlier user choices in the questionnaire remain the target; this prioritization reflects the request to avoid an overwhelming project.

### P0: Core workflows

| ID | Requirement |
|---|---|
| AUTH-01 | Secure owner setup, customer invite-based registration, login/logout and role-based authorization. No public owner-role selection. |
| CAL-01 | Interactive monthly meal history calendar for customers and business owners, displaying date-wise orders, meal sessions, quantities, order statuses and daily billable amounts. |
| CFG-01 | Owner configures business name, time zone, operating days, meal sessions, plate variants and base prices. |
| MENU-01 | Create, edit and publish daily menus per date/session, copy a previous menu, support named fixed combinations and selectable dishes with plate variants. |
| MENU-02 | Configurable automatic ordering deadlines, explicit manual open/close controls; only the current open session is orderable. |
| ORD-01 | Owner can configure automatic or manual confirmation. Customers can order multiple items and quantities in one order per date/session. |
| ORD-02 | Owner can enter an order on a customer's behalf; record creator and require customer acknowledgement for otherwise unverified manual records before they become billable. |
| ORD-03 | Customer modifications/cancellations before cutoff; after cutoff, owner approval is necessary. |
| ORD-04 | Validate order state transitions; owner confirms/rejects pending orders and marks confirmed orders fulfilled. |
| KIT-01 | Owner sees consolidated confirmed quantities grouped by dish/variant, customer orders, instructions and fulfilment state. |
| BILL-01 | Only fulfilled orders that meet acknowledgement requirements are billable; snapshot item names/prices and derive charges in integer paise on server. |
| BILL-02 | Weekly or monthly itemized bills, manually generated with automated calculation; historical bills remain auditable. |
| PAY-01 | Owner records cash/UPI payments; customers may submit payment records for owner verification. Support partial payments; pending or rejected payments do not reduce balance. |
| LEDGER-01 | Show individual meal history, bills, corrections, verified payments and outstanding balance. Carry unpaid amounts forward without duplicating charges. |
| DIS-01 | Customer disputes a specific fulfilled order; owner rejects or resolves it using auditable separate adjustment entries, never silently rewriting fulfilled order records. |
| DASH-01 | Owner dashboard: order and preparation counts, customers, billed charges and outstanding amounts; customer dashboard: current menu, active order, history and balance. |

### P1: Defer until core acceptance tests pass

- Reusable named menu templates beyond copying a prior menu.
- Scheduled automatic bill generation (manual generation with automatic computation is P0).
- Session order capacity limit (if built, enforce atomically; define whether limit counts orders or plates—selected requirement is orders).
- Owner proposes alternative meal, customer accepts/rejects; until built, reject/cancel or create an explicit approved modification.
- Owner-controlled ordering restriction for unpaid balances.
- PDF bill and CSV exports.
- More detailed analytics.

### Out of scope

Delivery, riders, marketplace, online payment gateway, prepaid subscriptions, discounts/additional fees, advance/overpayments, ingredient inventory, external notification services, native apps, public hosting. In-app status visibility is sufficient. No group billing; one person may pay for others externally but each customer's recorded payment must be allocated to their own account.

## 4. Workflows and business rules

### 4.1 Onboarding & configuration

Owner is bootstrapped securely (e.g. local seed/setup command with environment credentials); rotate invite code, share code/link privately. Customer signs up using valid invite, unique email and password. No user controls their role in a request. Owner can configure sessions and variants without changing historical meals. Referenced settings are deactivated rather than deleted.

### 4.2 Menu and ordering

1. Owner chooses date/session, creates offerings (fixed combination or dish with allowed plate variants), sets price/adjustments and deadline, publishes.
2. Customer views currently active ordering session, selects items and quantities, optionally adds instructions.
3. API verifies identity, current session, availability, cutoff and item/variant pairing; computes price from authoritative menu. A unique order record prevents accidental duplicates.
4. Manual confirmation: PLACED; auto confirmation: CONFIRMED. Owner sees preparation totals for confirmed active orders, with pending and fulfilled separately visible.
5. Before cutoff a customer can edit/cancel their own nonterminal order. An edit to a confirmed order in manual mode returns it to PLACED for review; auto mode revalidates and confirms.
6. After cutoff customer submits a modification/cancellation request; owner approves or rejects. Do not change billable quantities merely by submitting a request. If resulting price changes, customer must explicitly agree.
7. Owner marks confirmed order FULFILLED once delivered at pickup/on-site. Terminal order history cannot be edited/deleted.

States: PLACED, CONFIRMED, FULFILLED, REJECTED, CANCELLED. Allowed transitions: PLACED → CONFIRMED / REJECTED / CANCELLED; CONFIRMED → FULFILLED / CANCELLED / PLACED (manual reconfirmation on edit). Terminal records remain terminal. A cancelled/rejected order can be reactivated only by explicitly opening a new revision on the same unique record before cutoff with auditable history; simpler MVP may disallow reordering after cancellation and disclose this limitation. Owner corrections after fulfilment use disputes/adjustments only.

Owner-created retrospective meal: customer acknowledges exact quantity and price; if rejected it stays nonbillable. Once acknowledged, the owner may mark fulfilled (including a past service date). Do not bypass this gate through an owner-only status change.

### 4.3 Billing and payments

- Owner generates a bill for a selected eligible weekly/monthly period (business time zone) and customer. Use fulfilled orders by service date. Never bill one order twice.
- Every line displays service date/session, item, quantity, unit price, amount. Bills show opening outstanding as informational, current charges, corrections, verified payments and current due.
- Maintain outstanding from finalized current-period charges + finalized adjustments − verified payments across all periods. Do not add carried-forward balances again into ledger totals. See DATABASE_DESIGN.md for exact invariants.
- Payment records support partial amounts, cash and UPI/reference as appropriate. Verify once, reject invalid records, block overpayment under MVP rules. Pending amounts are visible but excluded from balance.
- For a disputed order, customer supplies a reason. Owner resolves with rationale and a signed correction (e.g. -₹80 for an incorrect fulfilled plate) or rejects with rationale. Original order and bill lines remain visible. Corrections affect the outstanding balance once and must not make it negative without explicit support for credits/refunds (out of MVP).
- No discounts, discretionary fees or silent deletions.

### 4.4 Meal history calendar

The application shall provide an interactive monthly calendar
for reviewing historical meal orders.

#### Customer calendar
- Display the customer's individual meal history.
- Navigate between months.
- Select a date to view all orders for that day.
- Display meal sessions, dishes, plate variants, quantities,
  historical prices and order statuses.
- Display the total billable amount for the selected day.
- Visually distinguish fulfilled, pending and cancelled orders.
- Provide a clear empty state for dates without orders.

#### Business owner calendar
- Display business-wide meal activity by date.
- Filter the calendar by individual customer.
- Select a date to view customer-wise order details.
- Display total full/half or custom plate quantities,
  fulfilled orders and billable amounts.

#### Business rules
- Use the existing orders collection as the source of truth.
- Group orders by service date in the business timezone.
- Only eligible fulfilled orders contribute to billable totals.
- Cancelled and rejected orders remain visible in history
  but do not contribute to billable amounts.
- Display approved corrections separately and include them
  in the net amount for the relevant meal.
- Customers must only have access to their own records.
- Calendar history must reflect historical order snapshots,
  not current menu prices.

## 5. UI expectations

Shared Meallie identity with role-specific experiences: owner gets a practical desktop/tablet operations dashboard; customer gets a friendly mobile-first ordering and clear ledger. Both responsive. Accessible labels, readable contrast, keyboard/focus behavior, loaders, error/empty states and confirmation for irreversible actions. Suggested warm cream, forest green and terracotta; exact styling is flexible.

Owner: dashboard, settings, menu editor, orders/preparation, customers, billing/payments/disputes.
Customer: menu, current order, meal history, bills/payments, dispute actions. Show current *unbilled* fulfilled amount separately from finalized outstanding.

## 6. Assessment acceptance scenario

- Fresh installation documented; owner configures business and invites customer.
- Owner publishes session menu; customer places an order, owner confirms/fulfils; duplicate request cannot double-charge.
- Price change does not affect existing order. Owner generates itemized bill; second generation does not duplicate it.
- Customer submits partial payment; balance changes only after owner verification. Customer and owner balances match.
- Show correction with original history retained. Invalid input/unauthorized access returns clear errors.
- Automated tests cover critical API and calculation rules; manual checklist covers both roles.
- Public GitHub repo: setup, architecture, screenshots/demo, known limitations and 3–5 actual CodeZero activities including independent verification.

## 7. Open implementation decisions

The architecture/schema docs propose specific implementation defaults (e.g. timezone convention, JWT cookies, billing period anchors, correction constraints). They are engineering recommendations, not additional user-approved functionality. CodeZero should flag meaningful tradeoffs before implementation; keep scope fixed. Do not claim any functionality is built until verifiably implemented.
