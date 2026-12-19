import { randomBytes, randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeAll, beforeEach, afterAll, afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { connectDatabase } from '../../src/config/database.js';
import { loadLocalEnv } from '../../src/config/env.js';
import { uniqueTestDatabaseUri } from '../database.js';
import { User, Business, MealSession, Menu, Order, Bill, Payment, Adjustment, Variant } from '../../src/modules/models.js';

const origin = 'http://localhost:5173';
const secret = randomBytes(32).toString('hex');
const app = createApp({ NODE_ENV: 'test', CLIENT_ORIGIN: origin, JWT_SECRET: secret, JWT_EXPIRES_IN: '1h' });
const models = [Adjustment, Payment, Bill, Order, Menu, Variant, MealSession, Business, User];
let connected = false, safe = false, owner, customer;
const data = response => response.body.data;
function api(user, method, path, body) {
  return request(app)[method]('/api/v1' + path).set('Origin', origin)
    .set('Cookie', 'meallie_session=' + jwt.sign({ sub: user.id }, secret, { algorithm: 'HS256', expiresIn: '1h' })).send(body);
}
beforeAll(async () => {
  loadLocalEnv();
  await connectDatabase(uniqueTestDatabaseUri(process.env));
  connected = true;
  for (const model of models) if (await model.exists({})) throw new Error('Unique test namespace unexpectedly contains records; retained.');
  safe = true;
}, 60000);
beforeEach(async () => {
  if (!safe) throw new Error('No isolated database.');
  for (const model of models) await model.deleteMany({});
  owner = await User.create({ name: 'Synthetic owner', email: 'owner@example.test', passwordHash: 'test-only', role: 'OWNER' });
  customer = await User.create({ name: 'Synthetic customer', email: 'customer@example.test', passwordHash: 'test-only', role: 'CUSTOMER' });
  await Business.create({ ownerId: owner.id, timezone: 'UTC' });
}, 30000);
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  if (safe) for (const model of models) await model.deleteMany({});
  if (connected) await mongoose.disconnect();
}, 60000);

async function menuFixture(day = '2025-11-10', state = 'PUBLISHED', window = ['08:00', '11:00', '14:00']) {
  const session = await MealSession.create({ name: randomUUID(), startTime: '00:00', defaultCutoffTime: '22:00', endTime: '23:59' });
  return Menu.create({ serviceDate: day, mealSessionId: session.id, state,
    opensAt: day + 'T' + window[0] + ':00Z', cutoffAt: day + 'T' + window[1] + ':00Z', closesAt: day + 'T' + window[2] + ':00Z',
    offerings: [{ offeringId: randomUUID(), name: 'Rice', kind: 'COMBO', pricePaise: 10000 }] });
}
function orderInput(menu) {
  return { menuId: menu.id, items: [{ offeringId: menu.offerings[0].offeringId, variantId: null, quantity: 1, unitPricePaise: 10000 }] };
}
async function fulfilled(day) {
  const menu = await menuFixture(day);
  const input = orderInput(menu);
  return Order.create({ customerId: customer.id, menuId: menu.id, mealSessionId: menu.mealSessionId,
    serviceDate: day, sessionNameSnapshot: 'Lunch', items: input.items.map(item => ({ ...item, dishNameSnapshot: 'Rice', lineTotalPaise: 10000 })),
    totalPaise: 10000, status: 'FULFILLED', acknowledgement: 'NOT_REQUIRED', source: 'CUSTOMER', createdById: customer.id });
}

it('serializes competing distinct-menu publications and published window edits', async () => {
  const [first, second] = await Promise.all([menuFixture('2025-11-10', 'DRAFT'), menuFixture('2025-11-10', 'DRAFT')]);
  const responses = await Promise.all([first, second].map(menu => api(owner, 'post', '/menus/' + menu.id + '/publish', { revision: 0 })));
  expect(responses.map(r => r.status).sort()).toEqual([200, 409]);
  expect(await Menu.countDocuments({ state: 'PUBLISHED' })).toBe(1);
  const winner = await Menu.findOne({ state: 'PUBLISHED' });
  const third = await menuFixture('2025-11-10', 'DRAFT', ['14:00', '16:00', '18:00']);
  const edit = { serviceDate: winner.serviceDate, mealSessionId: String(winner.mealSessionId), revision: winner.revision,
    opensAt: '2025-11-10T08:00:00Z', cutoffAt: '2025-11-10T15:00:00Z', closesAt: '2025-11-10T17:00:00Z',
    offerings: [{ offeringId: winner.offerings[0].offeringId, name: 'Rice', kind: 'COMBO', pricePaise: 10000 }] };
  const competing = await Promise.all([api(owner, 'patch', '/menus/' + winner.id, edit), api(owner, 'post', '/menus/' + third.id + '/publish', { revision: 0 })]);
  expect(competing.map(r => r.status).sort()).toEqual([200, 409]);
}, 30000);

it.each(['WEEKLY', 'MONTHLY'])('routes late meals forward after %s finalization and replays existing periods', async cycle => {
  await Business.updateOne({}, { billingCycle: cycle });
  await fulfilled('2025-11-12');
  const bill = data(await api(owner, 'post', '/bills/generate', { customerId: customer.id, serviceDate: '2025-11-12' }).expect(200));
  const late = await fulfilled('2025-10-01');
  await api(owner, 'post', '/bills/generate', { customerId: customer.id, serviceDate: '2025-10-01' }).expect(409);
  const replay = data(await api(owner, 'post', '/bills/generate', { customerId: customer.id, serviceDate: '2025-11-12' }).expect(200));
  expect(replay._id).toBe(bill._id);
  expect((await Order.findById(late.id)).billId).toBeNull();
  const next = data(await api(owner, 'post', '/bills/generate', { customerId: customer.id, serviceDate: '2025-12-10' }).expect(200));
  expect(next.orderLines).toEqual([expect.objectContaining({ orderId: late.id, serviceDate: late.serviceDate, priorPeriod: true })]);
  expect(data(await api(owner, 'get', '/ledger').expect(200)).outstandingPaise).toBe(20000);
  expect(data(await api(customer, 'get', '/ledger').expect(200)).outstandingPaise).toBe(20000);
}, 30000);

it('replays concurrent owner receipts and customer submissions without hiding distinct same-amount payments', async () => {
  await fulfilled('2025-11-10');
  const bill = data(await api(owner, 'post', '/bills/generate', { customerId: customer.id, serviceDate: '2025-11-10' }).expect(200));
  const body = { billId: bill._id, amountPaise: 1000, method: 'CASH', paidAt: '2025-11-10T00:00:00Z', idempotencyKey: randomUUID() };
  const responses = await Promise.all([api(owner, 'post', '/payments', body).expect(201), api(owner, 'post', '/payments', body).expect(201)]);
  expect(data(responses[0])._id).toBe(data(responses[1])._id);
  await api(owner, 'post', '/payments', { ...body, amountPaise: 2000 }).expect(409);
  await api(owner, 'post', '/payments', { ...body, idempotencyKey: randomUUID() }).expect(201);
  const pendingBody = { ...body, idempotencyKey: randomUUID(), method: 'UPI', reference: 'SYNTHETIC-TEST' };
  const pending = data(await api(customer, 'post', '/payments', pendingBody).expect(201));
  await api(owner, 'post', '/payments/' + pending._id + '/verify', {}).expect(200);
  const replay = data(await api(customer, 'post', '/payments', pendingBody).expect(201));
  expect(replay).toMatchObject({ _id: pending._id, state: 'VERIFIED' });
  expect(await Payment.countDocuments({})).toBe(3);
  expect(data(await api(customer, 'get', '/ledger').expect(200)).outstandingPaise).toBe(7000);
  expect(data(await api(owner, 'get', '/ledger').expect(200)).outstandingPaise).toBe(7000);
}, 30000);

it('retains exact proposals, actors and decisions across rejected and approved requests', async () => {
  const order = await fulfilled('2025-11-10');
  await Order.updateOne({ _id: order.id }, { status: 'CONFIRMED' });
  const edit = quantity => ({ revision: quantity === 2 ? 0 : 2, instructions: 'Less spice', reason: 'Schedule changed', items: [{ offeringId: order.items[0].offeringId, variantId: null, quantity, unitPricePaise: 10000 }] });
  await api(customer, 'patch', '/orders/' + order.id, edit(2)).expect(200);
  await api(owner, 'post', '/orders/' + order.id + '/actions', { revision: 1, action: 'REJECT_CHANGE', reason: 'Already preparing' }).expect(200);
  expect((await Order.findById(order.id)).totalPaise).toBe(10000);
  await api(customer, 'patch', '/orders/' + order.id, edit(3)).expect(200);
  const final = data(await api(owner, 'post', '/orders/' + order.id + '/actions', { revision: 3, action: 'APPROVE_CHANGE', reason: 'Confirmed by kitchen' }).expect(200));
  expect(final.changeRequestHistory.map(r => r.state)).toEqual(['OPEN', 'REJECTED', 'OPEN', 'APPROVED']);
  expect(final.changeRequestHistory[0]).toMatchObject({ requestedBy: customer.id, totalPaise: 20000, instructions: 'Less spice', items: [expect.objectContaining({ quantity: 2 })] });
  expect(final.changeRequestHistory[1]).toMatchObject({ resolvedBy: owner.id, resolutionReason: 'Already preparing', requestId: final.changeRequestHistory[0].requestId });
  expect(final.changeRequestHistory[2].requestId).not.toBe(final.changeRequestHistory[0].requestId);
  expect(final.totalPaise).toBe(30000);
  expect(final.revisionHistory[0].totalPaise).toBe(10000);
}, 30000);

it('coordinates close versus placement and rolls back failed placement', async () => {
  const day = new Date().toISOString().slice(0, 10);
  const menu = await menuFixture(day, 'PUBLISHED', ['00:00', '23:59', '23:59']);
  let release, entered;
  const barrier = new Promise(resolve => { release = resolve; });
  const waiting = new Promise(resolve => { entered = resolve; });
  const original = Order.create.bind(Order);
  vi.spyOn(Order, 'create').mockImplementationOnce(async (...args) => { entered(); await barrier; return original(...args); });
  const placing = api(customer, 'post', '/orders', orderInput(menu)).then(response => response);
  await waiting;
  const closing = api(owner, 'post', '/menus/' + menu.id + '/close', { revision: 0 }).then(response => response);
  release();
  expect((await placing).status).toBe(201);
  expect((await closing).status).toBe(200);
  await api(customer, 'post', '/orders', orderInput(menu)).expect(409);
  expect(await Order.countDocuments({})).toBe(1);
  await api(owner, 'post', '/menus/' + menu.id + '/open', { revision: 1 }).expect(200);
  const other = await User.create({ name: 'Other synthetic customer', email: 'other@example.test', role: 'CUSTOMER', passwordHash: 'test-only' });
  const version = (await Business.findOne()).scheduleVersion;
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(Order, 'create').mockRejectedValueOnce(new Error('private driver diagnostic'));
  await api(other, 'post', '/orders', orderInput(menu)).expect(500);
  expect(log.mock.calls[0][0]).not.toContain('private driver diagnostic');
  expect((await Business.findOne()).scheduleVersion).toBe(version);
  expect(await Order.countDocuments({ customerId: other.id })).toBe(0);
}, 30000);

it('serializes price editing versus placement and requires current-price assent after the edit', async () => {
  const day = new Date().toISOString().slice(0, 10);
  const menu = await menuFixture(day, 'PUBLISHED', ['00:00', '23:59', '23:59']);
  const edit = { serviceDate: day, mealSessionId: String(menu.mealSessionId), revision: 0,
    opensAt: menu.opensAt.toISOString(), cutoffAt: menu.cutoffAt.toISOString(), closesAt: menu.closesAt.toISOString(),
    offerings: [{ offeringId: menu.offerings[0].offeringId, name: 'Rice updated', kind: 'COMBO', pricePaise: 20000 }] };
  const [placed, changed] = await Promise.all([api(customer, 'post', '/orders', orderInput(menu)), api(owner, 'patch', '/menus/' + menu.id, edit)]);
  expect(changed.status).toBe(200);
  expect([201, 409]).toContain(placed.status);
  if (placed.status === 201) expect(data(placed).items[0]).toMatchObject({ unitPricePaise: 10000, dishNameSnapshot: 'Rice' });
  const other = await User.create({ name: 'Other synthetic customer', email: 'new@example.test', role: 'CUSTOMER', passwordHash: 'test-only' });
  await api(other, 'post', '/orders', orderInput(menu)).expect(409);
  const fresh = orderInput(menu); fresh.items[0].unitPricePaise = 20000;
  expect(data(await api(other, 'post', '/orders', fresh).expect(201)).items[0]).toMatchObject({ unitPricePaise: 20000, dishNameSnapshot: 'Rice updated' });
}, 30000);

it('paginates stable order and bill histories without crossing customer scope or changing array consumers', async () => {
  for (const day of ['2025-09-10', '2025-10-10', '2025-11-10']) {
    await fulfilled(day);
    await api(owner, 'post', '/bills/generate', { customerId: customer.id, serviceDate: day }).expect(200);
  }
  for (const path of ['/orders', '/bills']) {
    const first = await api(customer, 'get', path + '?limit=2').expect(200);
    const second = await api(customer, 'get', path + '?limit=2&cursor=' + first.body.meta.nextCursor).expect(200);
    expect(data(first)).toHaveLength(2);
    expect(data(second)).toHaveLength(1);
    expect(new Set([...data(first), ...data(second)].map(row => row._id)).size).toBe(3);
    expect(second.body.meta.nextCursor).toBeNull();
    await api(customer, 'get', path + '?cursor=invalid').expect(400);
    await api(customer, 'get', path + '?limit=2&customerId=' + owner.id).expect(403);
    expect(Array.isArray(data(await api(customer, 'get', path).expect(200)))).toBe(true);
  }
}, 30000);
