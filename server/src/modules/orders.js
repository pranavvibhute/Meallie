import { Router } from 'express';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { MealSession, Menu, Variant, Order, User, Adjustment } from './models.js';
import { owner } from './identity.js';
import { pageFields, pageAfter, sendPage } from './pagination.js';
import { amount, byId, date, eligible, fail, id, parse, scope, scheduleTransaction, send, settings, text, today, transaction } from './common.js';

const instant = z.iso.datetime({ offset: true }).transform(v => new Date(v));
const offering = z.strictObject({
  offeringId: z.string().uuid().optional(), name: text, description: z.string().max(500).default(''),
  kind: z.enum(['COMBO','DISH']), pricePaise: amount.optional(), variants: z.array(z.strictObject({ variantId: id, adjustmentPaise: z.number().int().min(-100000000).max(100000000) })).max(20).default([]),
});
const menuFields = {
  serviceDate: date, mealSessionId: id, opensAt: instant, cutoffAt: instant, closesAt: instant,
  offerings: z.array(offering).min(1).max(50),
};
export function isOpen(menu, business, now = new Date()) {
  return menu.state === 'PUBLISHED' && menu.serviceDate === today(business.timezone, now)
    && business.operatingDays.includes(new Date(menu.serviceDate + 'T00:00:00Z').getUTCDay())
    && menu.opensAt <= now && now < menu.closesAt && menu.manualOrderingOverride !== 'CLOSED'
    && (menu.manualOrderingOverride === 'OPEN' || now < menu.cutoffAt);
}
export async function currentMenus(business, now = new Date()) {
  const sessions = await MealSession.find({ active: true }).select('name').lean();
  const names = new Map(sessions.map(session => [String(session._id), session.name]));
  const menus = await Menu.find({
    serviceDate: today(business.timezone, now), state: 'PUBLISHED',
    mealSessionId: { $in: sessions.map(session => session._id) },
  }).sort('opensAt _id').lean();
  return menus.filter(menu => isOpen(menu, business, now)).map(menu => ({
    ...menu,
    mealSessionName: names.get(String(menu.mealSessionId)),
    orderingEndsAt: menu.manualOrderingOverride === 'OPEN' ? menu.closesAt : menu.cutoffAt,
  }));
}
async function isOrderable(menu, business, session) {
  return isOpen(menu, business) && Boolean(await MealSession.exists({ _id: menu.mealSessionId, active: true }).session(session ?? null));
}
async function ensureNoOverlap(menu, excludeId, session) {
  const overlap = await Menu.exists({ _id: { $ne: excludeId }, serviceDate: menu.serviceDate, state: 'PUBLISHED',
    opensAt: { $lt: menu.closesAt }, closesAt: { $gt: menu.opensAt } }).session(session);
  if (overlap) fail(409, 'Another published session overlaps this ordering window.');
}
async function menuInput(body, session) {
  const input = parse(menuFields, body);
  const business = await settings(session);
  const mealSession = await byId(MealSession, input.mealSessionId, { active: true }, session);
  if (!business.operatingDays.includes(new Date(input.serviceDate + 'T00:00:00Z').getUTCDay())) fail(400, 'Business is closed on this day.');
  if (!(input.opensAt < input.cutoffAt && input.cutoffAt <= input.closesAt) || today(business.timezone, input.closesAt) !== input.serviceDate || today(business.timezone, input.opensAt) !== input.serviceDate) fail(400, 'Menu window must be within service date and start before cutoff.');
  const snapshots = [];
  for (const item of input.offerings) {
    const offeringId = item.offeringId || randomUUID();
    if (item.kind === 'COMBO') {
      if (item.pricePaise == null) fail(400, 'Combination requires a price.');
      snapshots.push({ offeringId, name: item.name, description: item.description, kind: item.kind, pricePaise: item.pricePaise });
      continue;
    }
    if (!item.variants.length || new Set(item.variants.map(v => v.variantId)).size !== item.variants.length) fail(400, 'Select distinct variants.');
    const allowedVariants = [];
    for (const v of item.variants) {
      const variant = await byId(Variant, v.variantId, { active: true }, session);
      const finalPricePaise = variant.basePricePaise + v.adjustmentPaise;
      if (finalPricePaise < 0 || finalPricePaise > 100000000) fail(400, 'Invalid final price.');
      allowedVariants.push({ ...v, variantName: variant.name, basePricePaise: variant.basePricePaise, finalPricePaise });
    }
    snapshots.push({ offeringId, name: item.name, description: item.description, kind: item.kind, allowedVariants });
  }
  input.offerings = snapshots;
  if (new Set(input.offerings.map(o => o.offeringId)).size !== input.offerings.length) fail(400, 'Duplicate offering.');
  return { ...input, mealSessionId: mealSession.id };
}
export const itemInput = z.strictObject({ offeringId: z.string().uuid(), variantId: id.nullable().default(null), quantity: z.number().int().min(1).max(100), unitPricePaise: amount });
const orderFields = { items: z.array(itemInput).min(1).max(50), instructions: z.string().max(500).default('') };
export function priceItems(menu, items, previous = []) {
  const keys = new Set();
  return items.map(item => {
    const key = item.offeringId + ':' + item.variantId;
    if (keys.has(key)) fail(400, 'Duplicate order item.');
    keys.add(key);
    const old = previous.find(p => p.offeringId === item.offeringId && p.variantId === item.variantId && p.quantity === item.quantity);
    if (old && old.unitPricePaise === item.unitPricePaise) return old;
    const dish = menu.offerings.find(o => o.offeringId === item.offeringId);
    const variant = dish?.allowedVariants?.find(v => v.variantId === item.variantId);
    if (!dish || (dish.kind === 'DISH' && !variant) || (dish.kind === 'COMBO' && item.variantId)) fail(400, 'Unavailable offering.');
    const unitPricePaise = dish.kind === 'COMBO' ? dish.pricePaise : variant.finalPricePaise;
    if (item.unitPricePaise !== unitPricePaise) fail(409, 'Menu price changed. Review the price before ordering.');
    return { ...item, dishNameSnapshot: dish.name, variantNameSnapshot: variant?.variantName ?? null, unitPricePaise, lineTotalPaise: unitPricePaise * item.quantity };
  });
}
const total = items => items.reduce((sum, item) => sum + item.lineTotalPaise, 0);
export const activeOrderStatuses = ['PLACED', 'CONFIRMED'];
const active = order => activeOrderStatuses.includes(order.status);
const revision = z.number().int().nonnegative();
async function updateOrder(order, changes, req, session) {
  const history = { from: order.status, to: changes.status ?? order.status, actorId: req.user.id, at: new Date(), reason: changes.reason };
  delete changes.reason;
  const push = { statusHistory: history };
  if (changes.changeRequest) {
    const request = changes.changeRequest;
    if (!request.requestId) request.requestId = randomUUID();
    // Only customers create requests; an owner deciding a legacy request is
    // its resolver, never its requester.
    if (!request.requestedBy) request.requestedBy = order.customerId;
    push.changeRequestHistory = { ...request, recordedAt: new Date() };
    // Older requests predate the audit array: capture their original proposal once.
    if (order.changeRequest && !(order.changeRequestHistory?.length)) {
      push.changeRequestHistory = { $each: [{ ...order.changeRequest.toObject(), recordedAt: new Date() }, push.changeRequestHistory] };
    }
  }
  const updated = await Order.findOneAndUpdate({ _id: order.id, revision: order.revision }, { $set: changes, $inc: { revision: 1 }, $push: push }, { returnDocument: 'after', session, runValidators: true });
  if (!updated) fail(409, 'Order has changed. Refresh and retry.');
  return updated;
}
export function orderRoutes() {
  const router = Router();
  router.get('/menus/current', async (_req, res) => {
    const business = await settings();
    send(res, await currentMenus(business));
  });
  router.get('/menus', owner, async (_req, res) => send(res, await Menu.find().sort('-serviceDate').limit(200)));
  router.post('/menus', owner, async (req, res) => send(res, await Menu.create(await menuInput(req.body)), 201));
  router.patch('/menus/:id', owner, async (req, res) => {
    const result = await scheduleTransaction(async session => {
      const { revision: expected, ...body } = req.body;
      const menu = await byId(Menu, req.params.id, {}, session);
      if (revision.parse(expected) !== menu.revision || menu.state === 'CLOSED') fail(409, 'Menu cannot be edited.');
      const input = await menuInput(body, session);
      if (input.serviceDate !== menu.serviceDate || input.mealSessionId !== String(menu.mealSessionId)) fail(400, 'Menu date and session are fixed.');
      if (menu.state === 'PUBLISHED') await ensureNoOverlap(input, menu.id, session);
      const saved = await Menu.findOneAndUpdate({ _id: menu.id, revision: expected }, { $set: input, $inc: { revision: 1 } }, { returnDocument: 'after', session, runValidators: true });
      if (!saved) fail(409, 'Menu has changed.');
      return saved;
    });
    send(res, result);
  });
  router.post('/menus/:id/duplicate', owner, async (req, res) => {
    const source = await byId(Menu, req.params.id);
    const input = parse({ serviceDate: date, mealSessionId: id, opensAt: instant, cutoffAt: instant, closesAt: instant }, req.body);
    const offerings = source.offerings.map(o => ({ offeringId: o.offeringId, name: o.name, description: o.description, kind: o.kind, pricePaise: o.pricePaise, variants: o.allowedVariants?.map(v => ({ variantId: v.variantId, adjustmentPaise: v.adjustmentPaise })) }));
    send(res, await Menu.create(await menuInput({ ...input, opensAt: input.opensAt.toISOString(), cutoffAt: input.cutoffAt.toISOString(), closesAt: input.closesAt.toISOString(), offerings })), 201);
  });
  router.post('/menus/:id/:action', owner, async (req, res) => {
    const result = await scheduleTransaction(async (session, business) => {
      const action = z.enum(['publish','close','open','default']).parse(req.params.action);
      const { revision: expected } = parse({ revision }, req.body);
      const menu = await byId(Menu, req.params.id, {}, session);
      if (menu.revision !== expected || (action !== 'publish' && menu.state !== 'PUBLISHED') || (action === 'publish' && menu.state !== 'DRAFT')) fail(409, 'Invalid menu transition.');
      if (action === 'publish') {
        await byId(MealSession, String(menu.mealSessionId), { active: true }, session);
        if (!business.operatingDays.includes(new Date(menu.serviceDate + 'T00:00:00Z').getUTCDay())) fail(409, 'Business is closed on this day.');
        await ensureNoOverlap(menu, menu.id, session);
      }
      const changes = action === 'publish' ? { state: 'PUBLISHED' } : { manualOrderingOverride: { close: 'CLOSED', open: 'OPEN', default: 'DEFAULT' }[action] };
      const saved = await Menu.findOneAndUpdate({ _id: menu.id, revision: expected }, { $set: changes, $inc: { revision: 1 } }, { returnDocument: 'after', session, runValidators: true });
      if (!saved) fail(409, 'Menu changed.');
      return saved;
    });
    send(res, result);
  });
  router.get('/orders/calendar', async (req, res) => {
    const { year, month, customerId } = parse({ year: z.coerce.number().int().min(2000).max(2100), month: z.coerce.number().int().min(1).max(12), customerId: id.optional() }, req.query);
    if (req.user.role === 'CUSTOMER' && customerId && customerId !== req.user.id) fail(403, 'Access denied.');
    const start = new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 10);
    const end = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
    const filter = { ...scope(req), serviceDate: { $gte: start, $lt: end } };
    if (customerId) filter.customerId = customerId;
    const orders = await Order.find(filter).sort('serviceDate');
    const adjustments = await Adjustment.find({ orderId: { $in: orders.map(o => o.id) }, state: 'APPROVED' });
    const days = {};
    for (const order of orders) {
      const day = days[order.serviceDate] ??= { orders: [], billablePaise: 0, correctionPaise: 0 };
      const correctionPaise = adjustments.filter(a => String(a.orderId) === order.id).reduce((sum, a) => sum + a.signedAmountPaise, 0);
      day.orders.push({ ...order.toObject(), correctionPaise });
      if (order.status === 'FULFILLED' && eligible.acknowledgement.$in.includes(order.acknowledgement)) {
        day.billablePaise += order.totalPaise; day.correctionPaise += correctionPaise;
      }
    }
    send(res, { days, timezone: (await settings()).timezone });
  });
  router.get('/orders/preparation', owner, async (req, res) => {
    const business = await settings();
    const { serviceDate = today(business.timezone), mealSessionId } = parse({ serviceDate: date.optional(), mealSessionId: id.optional() }, req.query);
    const orders = await Order.find({ serviceDate, ...(mealSessionId ? { mealSessionId } : {}) });
    const counts = Object.create(null);
    for (const order of orders.filter(o => o.status === 'CONFIRMED')) for (const item of order.items) {
      const key = [order.sessionNameSnapshot, item.dishNameSnapshot, item.variantNameSnapshot].filter(Boolean).join(' / ');
      counts[key] = (counts[key] || 0) + item.quantity;
    }
    send(res, { orders, counts });
  });
  router.get('/orders', async (req, res) => {
    const { limit = 200, cursor, customerId, status } = parse({ ...pageFields, customerId: id.optional(), status: z.enum(['PLACED', 'CONFIRMED', 'FULFILLED', 'CANCELLED', 'REJECTED']).optional() }, req.query);
    if (req.user.role === 'CUSTOMER' && customerId && customerId !== req.user.id) fail(403, 'Access denied.');
    const after = pageAfter(cursor, { serviceDate: date, createdAt: z.iso.datetime().transform(value => new Date(value)) });
    const rows = await Order.find({ ...scope(req), ...(customerId ? { customerId } : {}), ...(status ? { status } : {}), ...after }).sort('-serviceDate -createdAt -_id').limit(limit + 1);
    sendPage(res, rows, limit, ['serviceDate', 'createdAt']);
  });
  router.get('/orders/:id/menu', async (req, res) => {
    const order = await byId(Order, req.params.id, scope(req));
    send(res, await byId(Menu, String(order.menuId)));
  });
  router.get('/orders/:id', async (req, res) => send(res, await byId(Order, req.params.id, scope(req))));
  router.post('/orders', async (req, res) => {
    const input = parse({ ...orderFields, menuId: id, customerId: id.optional() }, req.body);
    const manual = req.user.role === 'OWNER';
    if (!manual && input.customerId) fail(403, 'Access denied.');
    const customerId = manual ? id.parse(input.customerId) : req.user.id;
    const result = await scheduleTransaction(async (dbSession, business) => {
      await byId(User, customerId, { role: 'CUSTOMER', active: true }, dbSession);
      const menu = await byId(Menu, input.menuId, {}, dbSession);
      if (!manual && !await isOrderable(menu, business, dbSession)) fail(409, 'Ordering is closed.');
      if (manual && menu.state === 'DRAFT') fail(409, 'Publish menu first.');
      const session = await byId(MealSession, String(menu.mealSessionId), {}, dbSession);
      const items = priceItems(menu, input.items);
      const status = business.confirmationMode === 'AUTO' || manual ? 'CONFIRMED' : 'PLACED';
      const [record] = await Order.create([{ customerId, menuId: menu.id, mealSessionId: session.id, sessionNameSnapshot: session.name, serviceDate: menu.serviceDate, items, totalPaise: total(items), instructions: input.instructions, status, source: manual ? 'OWNER' : 'CUSTOMER', createdById: req.user.id, acknowledgement: manual ? 'PENDING' : 'NOT_REQUIRED', statusHistory: [{ to: status, actorId: req.user.id, at: new Date() }] }], { session: dbSession });
      return record;
    });
    send(res, result, 201);
  });
  router.patch('/orders/:id', async (req, res) => {
    if (req.user.role !== 'CUSTOMER') fail(403, 'Customer access required.');
    const input = parse({ ...orderFields, revision, reason: text.optional() }, req.body);
    const order = await byId(Order, req.params.id, scope(req));
    if (order.revision !== input.revision || !active(order) || order.changeRequest?.state === 'OPEN' || order.acknowledgement === 'PENDING' || order.acknowledgement === 'REJECTED') fail(409, 'Order cannot be edited.');
    const menu = await byId(Menu, String(order.menuId));
    const business = await settings();
    const items = priceItems(menu, input.items, order.items);
    const changes = { items, totalPaise: total(items), instructions: input.instructions };
    if (!await isOrderable(menu, business)) {
      if (!input.reason) fail(400, 'Provide a reason for the change.');
      return send(res, await updateOrder(order, { changeRequest: { kind: 'EDIT', ...changes, state: 'OPEN', reason: input.reason, requestedAt: new Date() } }, req));
    }
    send(res, await updateOrder(order, { ...changes, revisionHistory: [...order.revisionHistory, { items: order.items, totalPaise: order.totalPaise, at: new Date() }], status: business.confirmationMode === 'MANUAL' ? 'PLACED' : 'CONFIRMED' }, req));
  });
  router.post('/orders/:id/actions', async (req, res) => {
    const input = parse({ revision, action: z.enum(['CONFIRM','REJECT','FULFIL','CANCEL','ACCEPT','DECLINE','APPROVE_CHANGE','REJECT_CHANGE']), reason: text.optional() }, req.body);
    const original = await byId(Order, req.params.id, scope(req));
    const result = await transaction(original.customerId, async session => {
      const order = await Order.findById(original.id).session(session);
      if (order.revision !== input.revision) fail(409, 'Order has changed.');
      const manual = req.user.role === 'OWNER';
      const { action } = input;
      let changes;
      if (['ACCEPT','DECLINE'].includes(action) && !manual && order.acknowledgement === 'PENDING' && active(order)) changes = { acknowledgement: action === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED', ...(action === 'DECLINE' ? { status: 'CANCELLED' } : {}) };
      if (action === 'CONFIRM' && manual && order.status === 'PLACED') changes = { status: 'CONFIRMED' };
      if (action === 'REJECT' && manual && order.status === 'PLACED') changes = { status: 'REJECTED' };
      if (action === 'FULFIL' && manual && order.status === 'CONFIRMED' && eligible.acknowledgement.$in.includes(order.acknowledgement)) changes = { status: 'FULFILLED', fulfilledAt: new Date() };
      if (action === 'CANCEL' && active(order) && order.changeRequest?.state !== 'OPEN') {
        if (manual || await isOrderable(await byId(Menu, String(order.menuId)), await settings())) changes = { status: 'CANCELLED' };
        else if (input.reason) changes = { changeRequest: { kind: 'CANCEL', reason: input.reason, state: 'OPEN', requestedAt: new Date() } };
      }
      if (manual && active(order) && order.changeRequest?.state === 'OPEN' && ['APPROVE_CHANGE','REJECT_CHANGE'].includes(action)) {
        const request = order.changeRequest.toObject();
        changes = { changeRequest: { ...request, state: action === 'APPROVE_CHANGE' ? 'APPROVED' : 'REJECTED', resolvedAt: new Date(), resolvedBy: req.user.id, resolutionReason: input.reason } };
        if (action === 'APPROVE_CHANGE') Object.assign(changes, request.kind === 'CANCEL' ? { status: 'CANCELLED' } : { items: request.items, totalPaise: request.totalPaise, instructions: request.instructions, status: 'CONFIRMED', revisionHistory: [...order.revisionHistory, { items: order.items, totalPaise: order.totalPaise, at: new Date() }] });
      }
      if (!changes || (order.changeRequest?.state === 'OPEN' && !['APPROVE_CHANGE','REJECT_CHANGE'].includes(action))) fail(409, 'Invalid order action.');
      return updateOrder(order, { ...changes, reason: input.reason }, req, session);
    });
    send(res, result);
  });
  return router;
}
