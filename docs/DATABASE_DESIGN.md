# Meallie — Database Design

**Status:** implemented MongoDB Atlas + Mongoose contract, updated 19 December 2026.
See PROJECT_SPECIFICATION.md and ARCHITECTURE.md. Names below are logical collection names; map consistently in Mongoose.

## 1. Collections and relationships

```mermaid
erDiagram
  USERS ||--o{ ORDERS : places
  MEAL_SESSIONS ||--o{ MENUS : schedules
  MEAL_VARIANTS ||--o{ MENUS : offers
  MENUS ||--o{ ORDERS : supplies
  USERS ||--o{ BILLS : receives
  BILLS o|--o{ ORDERS : includes
  USERS ||--o{ PAYMENTS : submits
  BILLS ||--o{ PAYMENTS : settles
  ORDERS ||--o{ ADJUSTMENTS : disputes
  BILLS o|--o{ ADJUSTMENTS : reflects
  USERS ||--o{ ADJUSTMENTS : requests
```

Singleton businessSettings governs sessions, variants and cycles. One business per database; no businessId/tenantId needed. All persistent records have ObjectId _id and createdAt/updatedAt unless otherwise specified. IDs are server-resolved. Date/time instants are UTC Date; serviceDate is YYYY-MM-DD in business timezone. Money is nonnegative safe integer paise except explicitly signed corrections. Positive quantities are bounded integers.

## 2. Schemas

### users
- name, email normalized lowercase (unique), passwordHash (not selected by default), role OWNER or CUSTOMER, active boolean.
- ledgerVersion integer default 0: used as serialization guard for balance changes.
- Only name and email contact fields are implemented.
- Indexes: unique email and partial unique role OWNER. Owner created by authorized setup, not public registration.

### businessSettings (singleton)
- singletonKey constant unique, businessName, timezone (IANA, initially Asia/Kolkata), operatingDays (0–6 convention documented).
- billingCycle WEEKLY or MONTHLY (weekly Monday-Sunday).
- confirmationMode AUTO/MANUAL, inviteCodeHash, inviteCodeUpdatedAt.
- ownerId, scheduleVersion (default 0) for transactional menu/configuration/order coordination. Invite hash is excluded for both roles.
- Preserve time zone and exact boundaries in bills. Changing cycle affects future periods only; no overlapping finalized bills.

### mealSessions
- name, active, startTime/endTime (local HH:mm), defaultCutoffTime.
- Unique case-sensitive name; do not hard-delete referenced sessions. Disallow ambiguous overnight intervals in MVP; require consistent start/cutoff/end configuration.

### mealVariants
- name, basePricePaise, active.
- Unique case-sensitive name. Full and half are configurable examples, not hardcoded.

### menus
- serviceDate, mealSessionId, state DRAFT/PUBLISHED/CLOSED, opensAt, cutoffAt, closesAt (absolute UTC instants), manualOrderingOverride DEFAULT/OPEN/CLOSED, revision.
- offerings embedded array with stable offeringId, name, description, kind COMBO/DISH.
  - COMBO: fixed components/description and fixed pricePaise.
  - DISH: allowedVariants [{variantId, variantName, basePricePaise, adjustmentPaise, finalPricePaise}].
- Freeze variant and dish prices into published menu revisions; preserve order snapshots independently.
- Unique (serviceDate, mealSessionId); query by date/state. Copy creates independent new menu for target date/session, validates uniqueness.
- Manual open override may bypass cutoff for current session, not permit ordering past/future sessions by customer. Keep actual active window explicit. Owner retrospective entry uses independent authorized flow.
- Offering and variant prices use typed embedded schemas; stable historical IDs remain strings. No template/capacity fields are implemented.

### orders
- customerId, menuId, mealSessionId, sessionNameSnapshot, serviceDate.
- items [{offeringId, dishNameSnapshot, variantId nullable, variantNameSnapshot nullable, quantity, unitPricePaise, lineTotalPaise}], totalPaise, instructions.
- status PLACED/CONFIRMED/FULFILLED/REJECTED/CANCELLED.
- createdById, source CUSTOMER/OWNER; acknowledgement NOT_REQUIRED/PENDING/ACCEPTED/REJECTED.
- revision, fulfilledAt, billId nullable.
- embedded statusHistory [{from, to, actorId, at, reason}], revisionHistory (prior item/total snapshots for applied edits).
- changeRequest optional {requestId, kind EDIT/CANCEL, items, totalPaise, instructions, reason, state OPEN/APPROVED/REJECTED, requestedAt, requestedBy, resolvedAt, resolvedBy, resolutionReason}. Items contain explicit customer price assent. One outstanding request at a time.
- changeRequestHistory appends the complete proposal and decision snapshots, with recordedAt. It preserves successive requests; current changeRequest remains compatible. New fields are optional on older valid records; previously overwritten evidence cannot be reconstructed.
- Unique (customerId, serviceDate, mealSessionId) even for cancelled records. Index (serviceDate, mealSessionId, status), (customerId, serviceDate desc, createdAt desc, _id desc), (customerId, billId, status, serviceDate).
- Update via compare-and-set on revision and current status; snapshot price only from validated server menu. Existing unchanged lines keep original agreed price; new/changed lines require explicit price agreement. FULFILLED is immutable except mechanical billing linkage; corrections use adjustments.
- Bill eligibility = status FULFILLED and acknowledgement NOT_REQUIRED or ACCEPTED and billId absent.

### bills
- customerId, periodStart, periodEndExclusive (local service dates), timezone, cycle, generatedAt, generatedBy.
- immutable orderLines [{orderId, serviceDate, sessionName, item snapshots, orderTotalPaise}].
- chargeTotalPaise = sum orderLines totals.
- Optional snapshot openingOutstandingPaise for display only (never counted as new charges). Payment and correction figures are live-derived from related verified records, not mutable copies of totals.
- state FINALIZED; no draft flow needed in P0. Bill line totals immutable.
- Unique (customerId, periodStart, periodEndExclusive); index customerId, periodStart.
- Finalized bill due = original charge total + approved linked corrections − verified linked payments. Account due = sum finalized bill dues. Expose any unbilled fulfilled charges separately.
- A period bill can be generated only once and after period end (or explicitly defined owner closure). For late acknowledged orders after finalization, include in the next eligible bill as separately labeled prior-period service lines, without changing original order date. New periods must start at or after the latest finalized end, even when an earlier nonoverlapping period has never been billed. Exact existing-period requests replay before the chronology check. Both weekly and monthly regressions verify late routing. Never silently drop late records.

### payments
- customerId, billId (required for allocation), amountPaise positive, method CASH/UPI, reference optional (required for UPI), submittedById, paidAt, recordedAt.
- state PENDING/VERIFIED/REJECTED; verifiedBy/verifiedAt; rejectionReason.
- Customer submissions pending; owner-recorded payments may be verified immediately through same verification service. Verify only once. Multiple partial payments per bill; reject amount above current bill outstanding. A reference is not globally unique. Optional idempotencyKey (UUID) is supplied by Meallie forms; partial unique index (submittedById, idempotencyKey) applies only to strings, preserving old keyless records. Under the ledger guard replay the existing receipt for matching bill/amount/method/reference/paidAt, or return 409 for changed details. Distinct keys allow identical receipts; keyless legacy callers retain their old non-idempotent behavior.
- Index (billId, state), plus the scoped partial unique key above. Preserve verified history; no silent deletion.

### adjustments
- orderId, customerId, billId nullable until billed, reason, requestedBy, state OPEN/APPROVED/REJECTED.
- signedAmountPaise default 0 while OPEN (nonpositive integer reduction; no discretionary charges). resolutionReason, resolvedBy, resolvedAt.
- Partial unique (orderId, state) where state OPEN prevents competing open disputes.
- Owner approval validates amount and ownership. A correction is immutable once approved. Cumulative reductions cannot exceed original order total; cannot produce a negative bill balance where refund/credit workflows are out of scope. In that case surface limitation and leave dispute open/reject with explanation.
- For unbilled order corrections, attach approved adjustment to eventual bill in the same transaction; unbilled net = eligible fulfilled charges plus approved unlinked corrections.

## 3. Monetary invariant and example

```text
lineTotal = quantity * unitPricePaise
orderTotal = sum(lineTotal)
billCharges = sum(assigned immutable order totals)
billNet = billCharges + sum(approved linked signed adjustments)
billOutstanding = billNet - sum(verified linked payments)
accountOutstanding = sum(billOutstanding across all bills)
unbilled = sum(eligible unassigned fulfilled orders) + sum(approved unlinked corrections)
```

Example: previous bill ₹600, verified payment ₹400 → ₹200 outstanding. Current bill ₹800, approved correction -₹80, verified payment ₹300 → ₹420 outstanding. Account due = ₹620. Previous ₹200 may display as carry-forward but must not be added to current bill charges. Pending payments are excluded. Display unbilled meals separately.

## 4. Atomicity and idempotence

- User registration: unique normalized email; handle duplicate-key race as 409.
- Schedule: increment Business.scheduleVersion before transactional overlap validation and menu transition/window writes. Settings/session/variant changes and order creation acquire the same guard. Guarded availability/price validation is the acceptance point; order insert and guard commit together.
- Order placement: unique compound index; return existing order or conflict on retry, never insert another. Edits compare revision/status; validated status changes use conditional updates.
- Bill generation: normalize period based on billing schedule, disallow overlap and concurrent generation for same customer. Start Mongo transaction, increment customer's ledgerVersion to serialize financial writes, check existing bill/period and monotonic finalization, select eligible orders with serviceDate before end (include labeled late eligible records), create bill snapshot, conditionally assign each order/adjustment once, verify affected counts, commit. Zero eligible charges: return explicit no-bill result or existing bill; document chosen behavior. Return existing same-period bill on idempotent repeat. Handle transaction retries and duplicate keys safely.
- Verify payment: transaction increments ledgerVersion first, rereads bill/payment/adjustments, checks pending state and available outstanding, transitions once; owner-recorded path uses same guard. Reject overpayment/second verification.
- Approve correction: same ledger serialization guard; validate order/bill and prior adjustments, compute resulting balance, conditionally transition OPEN to APPROVED, attach bill link if billed. No cross-customer references.
- All operations that modify charge eligibility or linkages and can race with billing (e.g. retrospective acknowledgement/fulfilment) should coordinate via the same guard or use conditional transactional updates and a documented late-order policy.
- When using Mongo transactions, confirm supported topology and test with parallel requests; ensure relevant indexes exist before serving requests. Use bounded retry for transient conflicts.

## 5. Index and query verification

Test unique constraints against actual MongoDB, not only schema-level validation. Inspect duplicate conflicts; ensure customer reads always scoped by authenticated ID. Use date/session indexes for menu and kitchen summaries, customer/date indexes for histories, payment/bill indexes for balances. Use aggregation or bounded service queries; never compute authoritative balances from frontend state. No passwords, invite secrets, payment references or real customer identities in sample seed or screenshots.

## 6. Validation compatibility and operational limits

Typed item/menu/variant/history/bill-line subdocuments replace Mixed. Enums reject unsupported lifecycle values; quantities and money require bounded/safe integer values, payments are strictly positive, and corrections nonpositive. Item multiplication and document order-total equality are validated on create/save; HTTP services calculate totals and enforce transitions, ownership, bill linkage and cumulative bounds. Mongoose query validators do not replace cross-document transaction rules, and arbitrary raw database writes bypass application protection.

No data migration or deletion is required. New audit/idempotency/guard fields are optional or defaulted for existing valid records. Run npm --prefix server run check:data for a read-only, no-index-creation audit before applying schemas to another database. The local audit checked 13 existing records with zero validation errors on 19 December 2026. No persisted bill/payment/adjustment existed in that database; those shapes were exercised in isolated integration tests.

Order pages use descending (serviceDate, createdAt, _id) cursors; optional bill pages use (periodStart, _id). Old data-array contracts remain. Account ledger calculations still read full financial histories to preserve authoritative totals. Payment/adjustment lists remain capped at 200, and broader aggregation/pagination is deferred. Schemas and indexes in server/src/modules/models.js are authoritative for implemented fields.
