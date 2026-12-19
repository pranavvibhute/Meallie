import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Adjustment, Bill, Order, Payment, User } from './models.js';
import { owner } from './identity.js';
import { pageFields, pageAfter, sendPage } from './pagination.js';
import { activeOrderStatuses, currentMenus } from './orders.js';
import { amount, byId, date, eligible, fail, id, parse, scope, send, settings, text, today, transaction } from './common.js';

export function periodFor(serviceDate, cycle) {
  const start = new Date(serviceDate + 'T00:00:00Z');
  if (cycle === 'MONTHLY') start.setUTCDate(1);
  else start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
  const end = new Date(start);
  if (cycle === 'MONTHLY') end.setUTCMonth(end.getUTCMonth() + 1);
  else end.setUTCDate(end.getUTCDate() + 7);
  return { periodStart: start.toISOString().slice(0, 10), periodEndExclusive: end.toISOString().slice(0, 10) };
}
const sum = (rows, key) => rows.reduce((value, row) => value + row[key], 0);
async function balances(filter, session, limit) {
  let query = Bill.find(filter).sort('-periodStart -_id').session(session ?? null);
  if (limit) query = query.limit(limit);
  const bills = await query;
  const payments = await Payment.find({ billId: { $in: bills.map(b => b.id) }, state: 'VERIFIED' }).session(session ?? null);
  const adjustments = await Adjustment.find({ billId: { $in: bills.map(b => b.id) }, state: 'APPROVED' }).session(session ?? null);
  return bills.map(bill => {
    const paidPaise = sum(payments.filter(p => String(p.billId) === bill.id), 'amountPaise');
    const correctionPaise = sum(adjustments.filter(a => String(a.billId) === bill.id), 'signedAmountPaise');
    return { ...bill.toObject(), paidPaise, correctionPaise, outstandingPaise: bill.chargeTotalPaise + correctionPaise - paidPaise };
  });
}
async function ledger(filter, session) {
  const bills = await balances(filter, session);
  const orders = await Order.find({ ...filter, ...eligible, billId: null }).session(session ?? null);
  const adjustments = await Adjustment.find({ ...filter, state: 'APPROVED', billId: null }).session(session ?? null);
  return { bills, outstandingPaise: sum(bills, 'outstandingPaise'), unbilledPaise: sum(orders, 'totalPaise') + sum(adjustments, 'signedAmountPaise'), billedPaise: sum(bills, 'chargeTotalPaise') };
}
function readSnapshot(work) {
  return mongoose.connection.transaction(work, { readConcern: { level: 'snapshot' } });
}
async function dashboardActivity(req) {
  const business = await settings();
  const now = new Date();
  const serviceDate = today(business.timezone, now);
  const customer = req.user.role === 'CUSTOMER';
  const activityFilter = customer
    ? { ...scope(req), $or: [{ serviceDate }, { status: { $in: activeOrderStatuses } }] }
    : { serviceDate };
  const [orders, menus] = await Promise.all([
    Order.find(activityFilter).sort('-serviceDate -createdAt').lean(),
    currentMenus(business, now),
  ]);
  const counts = { PLACED: 0, CONFIRMED: 0, FULFILLED: 0, CANCELLED: 0, REJECTED: 0 };
  const preparation = Object.create(null);
  const sessionCounts = Object.create(null);
  for (const order of orders) {
    if (order.serviceDate !== serviceDate) continue;
    if (Object.hasOwn(counts, order.status)) counts[order.status]++;
    const session = sessionCounts[order.sessionNameSnapshot] ??= Object.create(null);
    session[order.status] = (session[order.status] || 0) + 1;
    if (order.status === 'CONFIRMED') for (const item of order.items) {
      const key = [order.sessionNameSnapshot, item.dishNameSnapshot, item.variantNameSnapshot].filter(Boolean).join(' / ');
      preparation[key] = (preparation[key] || 0) + item.quantity;
    }
  }
  return {
    today: serviceDate, timezone: business.timezone, counts, sessionCounts, preparation,
    menus: menus.map(({ _id, mealSessionId, mealSessionName, cutoffAt, orderingEndsAt, manualOrderingOverride, offerings }) => ({
      id: _id, mealSessionId, mealSessionName, cutoffAt, orderingEndsAt, manualOrderingOverride,
      offerings: offerings.map(offering => offering.name),
    })),
    activeOrders: orders.filter(order => activeOrderStatuses.includes(order.status)),
  };
}
async function scopedFilter(req, pages = false) {
  const { customerId } = parse({ customerId: id.optional(), ...(pages ? pageFields : {}) }, req.query);
  if (req.user.role === 'CUSTOMER' && customerId && customerId !== req.user.id) fail(403, 'Access denied.');
  return customerId ? { customerId } : scope(req);
}
async function verifyPayment(payment, user, session) {
  if (payment.state !== 'PENDING') fail(409, 'Payment already reviewed.');
  const [bill] = await balances({ _id: payment.billId, customerId: payment.customerId }, session);
  if (!bill || payment.amountPaise > bill.outstandingPaise) fail(409, 'Payment exceeds outstanding balance.');
  payment.state = 'VERIFIED'; payment.verifiedBy = user.id; payment.verifiedAt = new Date();
  return payment.save({ session });
}
export function financeRoutes() {
  const router = Router();
  router.get('/ledger', async (req, res) => {
    const filter = await scopedFilter(req);
    send(res, await readSnapshot(session => ledger(filter, session)));
  });
  router.get('/bills', async (req, res) => {
    const filter = await scopedFilter(req, true);
    const { limit, cursor } = parse(pageFields, Object.fromEntries(Object.entries(req.query).filter(([key]) => key !== 'customerId')));
    if (limit || cursor) {
      const size = limit ?? 200;
      const rows = await readSnapshot(session => balances({ ...filter, ...pageAfter(cursor, { periodStart: date }) }, session, size + 1));
      return sendPage(res, rows, size, ['periodStart']);
    }
    send(res, await readSnapshot(session => balances(filter, session)));
  });
  router.get('/bills/:id', async (req, res) => {
    const bill = await byId(Bill, req.params.id, scope(req));
    send(res, (await readSnapshot(session => balances({ _id: bill.id }, session)))[0]);
  });
  router.post('/bills/generate', owner, async (req, res) => {
    const { customerId, serviceDate } = parse({ customerId: id, serviceDate: date }, req.body);
    const business = await settings();
    const period = periodFor(serviceDate, business.billingCycle);
    if (period.periodEndExclusive > today(business.timezone)) fail(409, 'Billing period has not ended.');
    const result = await transaction(customerId, async session => {
      const existing = await Bill.findOne({ customerId, ...period }).session(session);
      if (existing) return existing;
      if (await Bill.exists({ customerId, periodStart: { $lt: period.periodEndExclusive }, periodEndExclusive: { $gt: period.periodStart } }).session(session)) fail(409, 'Billing period overlaps an existing bill.');
      const latest = await Bill.findOne({ customerId }).sort('-periodEndExclusive').session(session);
      if (latest && period.periodStart < latest.periodEndExclusive) fail(409, 'Finalize a period after the latest bill. Late meals carry into the next bill.');
      const orders = await Order.find({ customerId, ...eligible, billId: null, serviceDate: { $lt: period.periodEndExclusive } }).sort('serviceDate').session(session);
      if (!orders.length) fail(409, 'No eligible unbilled meals.');
      const prior = await balances({ customerId, periodEndExclusive: { $lte: period.periodStart } }, session);
      const [bill] = await Bill.create([{ customerId, ...period, cycle: business.billingCycle, timezone: business.timezone, generatedAt: new Date(), generatedBy: req.user.id,
        orderLines: orders.map(o => ({ orderId: o.id, serviceDate: o.serviceDate, sessionName: o.sessionNameSnapshot, items: o.items, orderTotalPaise: o.totalPaise, priorPeriod: o.serviceDate < period.periodStart })),
        chargeTotalPaise: sum(orders, 'totalPaise'), openingOutstandingPaise: sum(prior, 'outstandingPaise') }], { session });
      const orderIds = orders.map(o => o.id);
      const assigned = await Order.updateMany({ _id: { $in: orderIds }, billId: null, ...eligible }, { $set: { billId: bill.id } }, { session });
      if (assigned.modifiedCount !== orders.length) fail(409, 'Order eligibility changed.');
      const adjustmentFilter = { orderId: { $in: orderIds }, state: 'APPROVED', billId: null };
      const adjustmentCount = await Adjustment.countDocuments(adjustmentFilter).session(session);
      const linked = await Adjustment.updateMany(adjustmentFilter, { $set: { billId: bill.id } }, { session });
      if (linked.modifiedCount !== adjustmentCount) fail(409, 'Adjustment eligibility changed.');
      return bill;
    });
    send(res, result);
  });
  router.get('/payments', async (req, res) => send(res, await Payment.find(await scopedFilter(req)).sort('-recordedAt').limit(200)));
  router.post('/payments', async (req, res) => {
    const input = parse({ idempotencyKey: z.string().uuid().optional(), billId: id, amountPaise: amount.min(1), method: z.enum(['CASH','UPI']), reference: z.string().max(200).optional(), paidAt: z.iso.datetime({ offset: true }).transform(v => new Date(v)) }, req.body);
    if (input.method === 'UPI' && !input.reference?.trim()) fail(400, 'UPI reference required.');
    if (input.paidAt > new Date()) fail(400, 'Payment date cannot be in the future.');
    const bill = await byId(Bill, input.billId, scope(req));
    const payment = await transaction(bill.customerId, async session => {
      if (input.idempotencyKey) {
        const existing = await Payment.findOne({ submittedById: req.user.id, idempotencyKey: input.idempotencyKey }).session(session);
        if (existing) {
          const same = String(existing.billId) === input.billId && existing.amountPaise === input.amountPaise
            && existing.method === input.method && (existing.reference ?? '') === (input.reference ?? '')
            && existing.paidAt.getTime() === input.paidAt.getTime();
          if (!same) fail(409, 'Payment retry key was already used for different details.');
          return existing;
        }
      }
      const [current] = await balances({ _id: bill.id }, session);
      if (input.amountPaise > current.outstandingPaise) fail(409, 'Payment exceeds outstanding balance.');
      const [record] = await Payment.create([{ ...input, customerId: bill.customerId, submittedById: req.user.id, recordedAt: new Date(), state: 'PENDING' }], { session });
      return req.user.role === 'OWNER' ? verifyPayment(record, req.user, session) : record;
    });
    send(res, payment, 201);
  });
  router.post('/payments/:id/verify', owner, async (req, res) => {
    parse({}, req.body ?? {});
    const original = await byId(Payment, req.params.id);
    send(res, await transaction(original.customerId, async session => verifyPayment(await Payment.findById(original.id).session(session), req.user, session)));
  });
  router.post('/payments/:id/reject', owner, async (req, res) => {
    const { reason } = parse({ reason: text }, req.body);
    const original = await byId(Payment, req.params.id);
    send(res, await transaction(original.customerId, async session => {
      const payment = await Payment.findById(original.id).session(session);
      if (payment.state !== 'PENDING') fail(409, 'Payment already reviewed.');
      payment.state = 'REJECTED'; payment.rejectionReason = reason; payment.verifiedBy = req.user.id; payment.verifiedAt = new Date();
      return payment.save({ session });
    }));
  });
  router.get('/adjustments', async (req, res) => send(res, await Adjustment.find(await scopedFilter(req)).sort('-createdAt').limit(200)));
  router.post('/adjustments', async (req, res) => {
    if (req.user.role !== 'CUSTOMER') fail(403, 'Customer access required.');
    const { orderId, reason } = parse({ orderId: id, reason: text }, req.body);
    const order = await byId(Order, orderId, { ...scope(req), ...eligible });
    const dispute = await transaction(order.customerId, async session => {
      const current = await Order.findOne({ _id: order.id, customerId: order.customerId, ...eligible }).session(session);
      if (!current) fail(409, 'Order is not eligible.');
      const [record] = await Adjustment.create([{ orderId, reason, customerId: current.customerId, billId: current.billId, requestedBy: req.user.id }], { session });
      return record;
    });
    send(res, dispute, 201);
  });
  router.post('/adjustments/:id/:action', owner, async (req, res) => {
    const action = z.enum(['resolve','reject']).parse(req.params.action);
    const input = parse({ reason: text, reductionPaise: amount.min(1).optional() }, req.body);
    if (action === 'resolve' && !input.reductionPaise) fail(400, 'Reduction required.');
    const original = await byId(Adjustment, req.params.id);
    send(res, await transaction(original.customerId, async session => {
      const record = await Adjustment.findById(original.id).session(session);
      if (record.state !== 'OPEN') fail(409, 'Dispute already reviewed.');
      const order = await Order.findOne({ _id: record.orderId, customerId: record.customerId, ...eligible }).session(session);
      if (!order) fail(409, 'Order is not eligible.');
      if (action === 'resolve') {
        const previous = await Adjustment.find({ orderId: order.id, state: 'APPROVED' }).session(session);
        if (input.reductionPaise > order.totalPaise + sum(previous, 'signedAmountPaise')) fail(409, 'Reduction exceeds order charges.');
        if (order.billId) {
          const [bill] = await balances({ _id: order.billId }, session);
          if (input.reductionPaise > bill.outstandingPaise) fail(409, 'Reduction exceeds outstanding balance.');
        }
        record.signedAmountPaise = -input.reductionPaise;
      }
      record.billId = order.billId; record.state = action === 'resolve' ? 'APPROVED' : 'REJECTED';
      record.resolutionReason = input.reason; record.resolvedBy = req.user.id; record.resolvedAt = new Date();
      return record.save({ session });
    }));
  });
  router.get('/dashboard/activity', async (req, res) => send(res, await dashboardActivity(req)));
  router.get('/dashboard', async (req, res) => {
    const filter = scope(req);
    const activity = await dashboardActivity(req);
    const recentPayments = await Payment.find(filter).sort('-recordedAt').limit(5);
    send(res, { ...await readSnapshot(session => ledger(filter, session)), ...activity,
      recentPayments: recentPayments.map(({ amountPaise, state, paidAt }) => ({ amountPaise, state, paidAt })),
      customers: req.user.role === 'OWNER' ? await User.countDocuments({ role: 'CUSTOMER', active: true }) : undefined });
  });
  return router;
}
