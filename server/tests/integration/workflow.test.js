import { randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { connectDatabase } from '../../src/config/database.js';
import { loadLocalEnv } from '../../src/config/env.js';
import { User, Business, MealSession, Variant, Menu, Order, Bill, Payment, Adjustment } from '../../src/modules/models.js';
import { uniqueTestDatabaseUri } from '../database.js';

const origin = 'http://localhost:5173';
const config = { NODE_ENV: 'test', CLIENT_ORIGIN: origin, JWT_SECRET: randomBytes(32).toString('hex'), JWT_EXPIRES_IN: '1h' };
const app = createApp(config);
const owner = request.agent(app), customer = request.agent(app), other = request.agent(app);
const models = [Adjustment, Payment, Bill, Order, Menu, Variant, MealSession, Business, User];
let connection, safeToClean = false;
const post = (agent, path, body) => agent.post('/api/v1' + path).set('Origin', origin).send(body);
const patch = (agent, path, body) => agent.patch('/api/v1' + path).set('Origin', origin).send(body);
const get = (agent, path) => agent.get('/api/v1' + path);
const data = response => response.body.data;
const pass = randomBytes(16).toString('hex');
const suffix = randomBytes(5).toString('hex');
const ownerEmail = 'owner-' + suffix + '@example.test';
const customerEmail = 'customer-' + suffix + '@example.test';
const calendarDate = '2025-11-10';

beforeAll(async () => {
  loadLocalEnv();
  connection = await connectDatabase(uniqueTestDatabaseUri(process.env));
  for (const model of models) if (await model.exists({})) throw new Error('Workflow tests require an empty isolated test database; existing records retained.');
  safeToClean = true;
  const user = await User.create({ name: 'Test owner', email: ownerEmail, role: 'OWNER', passwordHash: await bcrypt.hash(pass, 4) });
  await Business.create({ ownerId: user.id, timezone: 'UTC', confirmationMode: 'MANUAL' });
}, 60000);

afterAll(async () => {
  if (safeToClean) for (const model of models) await model.deleteMany({});
  if (connection) await mongoose.disconnect();
}, 60000);

it('completes authorized manual meal, calendar, bill, payment and correction workflow', async () => {
  await post(owner, '/auth/login', { email: ownerEmail, password: 'invalid-password' }).expect(401);
  await post(owner, '/auth/login', { email: ownerEmail, password: pass }).expect(200);
  await get(owner, '/auth/me').expect(200);
  const invite = data(await post(owner, '/business/invite/rotate', {}).expect(200)).inviteCode;
  const signup = { email: customerEmail, name: 'Test customer', password: pass, inviteCode: invite };
  await post(customer, '/auth/register', { ...signup, role: 'OWNER' }).expect(400);
  await post(customer, '/auth/register', { ...signup, inviteCode: 'invalid' }).expect(403);
  const account = data(await post(customer, '/auth/register', signup).expect(200));
  await post(other, '/auth/register', signup).expect(409);
  const otherAccount = data(await post(other, '/auth/register', { ...signup, email: 'other-' + suffix + '@example.test' }).expect(200));
  await get(customer, '/customers').expect(403);
  const businessSettings = { businessName: 'Test kitchen', timezone: 'UTC', operatingDays: [0, 1, 2, 3, 4, 5, 6], billingCycle: 'MONTHLY', confirmationMode: 'MANUAL' };
  await patch(owner, '/business/settings', businessSettings).expect(200);
  await patch(customer, '/business/settings', businessSettings).expect(403);
  await customer.post('/api/v1/orders').send({}).expect(403);
  const session = data(await post(owner, '/meal-sessions', { name: 'Lunch', active: true, startTime: '08:00', defaultCutoffTime: '11:00', endTime: '14:00' }).expect(201));
  const variant = data(await post(owner, '/meal-variants', { name: 'Full', active: true, basePricePaise: 10000 }).expect(201));
  const menuBody = { serviceDate: calendarDate, mealSessionId: session._id, opensAt: calendarDate + 'T08:00:00Z', cutoffAt: calendarDate + 'T11:00:00Z', closesAt: calendarDate + 'T14:00:00Z', offerings: [{ name: 'Rice', kind: 'DISH', variants: [{ variantId: variant._id, adjustmentPaise: 0 }] }] };
  const menu = data(await post(owner, '/menus', menuBody).expect(201));
  await post(owner, '/menus/' + menu._id + '/publish', { revision: menu.revision }).expect(200);
  const item = { offeringId: menu.offerings[0].offeringId, variantId: variant._id, quantity: 2, unitPricePaise: 10000 };
  const orderBody = { menuId: menu._id, customerId: account.id, items: [item] };
  await post(customer, '/orders', { menuId: menu._id, items: [item] }).expect(409);
  await post(owner, '/orders', { ...orderBody, items: [{ ...item, unitPricePaise: 1 }] }).expect(409);
  await post(owner, '/orders', { ...orderBody, items: [{ ...item, quantity: 0 }] }).expect(400);
  await post(owner, '/orders', { ...orderBody, items: [{ ...item, quantity: 101 }] }).expect(400);
  const order = data(await post(owner, '/orders', orderBody).expect(201));
  const unacknowledged = data(await post(owner, '/orders', { ...orderBody, customerId: otherAccount.id }).expect(201));
  await get(request(app), '/dashboard/activity').expect(401);
  const outstandingActivity = data(await get(customer, '/dashboard/activity').expect(200));
  expect(outstandingActivity.activeOrders).toEqual([expect.objectContaining({ _id: order._id, status: 'CONFIRMED', serviceDate: calendarDate })]);
  expect(outstandingActivity.counts.CONFIRMED).toBe(0);
  expect(data(await get(other, '/dashboard/activity').expect(200)).activeOrders.map(o => o._id)).toEqual([unacknowledged._id]);
  await post(owner, '/bills/generate', { customerId: otherAccount.id, serviceDate: calendarDate }).expect(409);
  await post(other, '/orders/' + unacknowledged._id + '/actions', { action: 'DECLINE', revision: 0 }).expect(200);
  await post(owner, '/bills/generate', { customerId: otherAccount.id, serviceDate: calendarDate }).expect(409);
  await post(owner, '/orders', orderBody).expect(409);
  await get(other, '/orders/' + order._id).expect(404);
  await get(other, '/orders/calendar?year=2025&month=11&customerId=' + account.id).expect(403);
  await post(owner, '/orders/' + order._id + '/actions', { action: 'FULFIL', revision: order.revision }).expect(409);
  const accepted = data(await post(customer, '/orders/' + order._id + '/actions', { action: 'ACCEPT', revision: order.revision }).expect(200));
  await post(owner, '/orders/' + order._id + '/actions', { action: 'FULFIL', revision: order.revision }).expect(409);
  await patch(owner, '/meal-variants/' + variant._id, { name: 'Full', active: true, basePricePaise: 15000 }).expect(200);
  const fulfilled = data(await post(owner, '/orders/' + order._id + '/actions', { action: 'FULFIL', revision: accepted.revision }).expect(200));
  expect(data(await get(customer, '/dashboard/activity').expect(200)).activeOrders).toEqual([]);
  expect(fulfilled.totalPaise).toBe(20000);
  const calendar = data(await get(customer, '/orders/calendar?year=2025&month=11').expect(200));
  expect(calendar.days[calendarDate].billablePaise).toBe(20000);
  const otherCalendar = data(await get(other, '/orders/calendar?year=2025&month=11').expect(200));
  expect(otherCalendar.days[calendarDate].orders[0].status).toBe('CANCELLED');
  expect(otherCalendar.days[calendarDate].orders[0]._id).toBe(unacknowledged._id);
  expect(otherCalendar.days[calendarDate].billablePaise).toBe(0);
  const billInput = { customerId: account.id, serviceDate: calendarDate };
  // Inject failure after bill creation and order assignment, before linking adjustments.
  const failure = vi.spyOn(Adjustment, 'updateMany').mockRejectedValueOnce(new Error('Injected write failure'));
  try {
    await post(owner, '/bills/generate', billInput).expect(500);
  } finally {
    failure.mockRestore();
  }
  expect(await Bill.countDocuments({ customerId: account.id })).toBe(0);
  expect((await Order.findById(order._id)).billId).toBeNull();
  expect(data(await get(customer, '/ledger').expect(200)).unbilledPaise).toBe(20000);
  const [first, second] = await Promise.all([post(owner, '/bills/generate', billInput), post(owner, '/bills/generate', billInput)]);
  expect(first.status).toBe(200); expect(second.status).toBe(200);
  expect(data(first)._id).toBe(data(second)._id);
  const bill = data(first);
  expect(bill.chargeTotalPaise).toBe(20000);
  await patch(owner, '/business/settings', { ...businessSettings, billingCycle: 'WEEKLY' }).expect(200);
  await post(owner, '/bills/generate', billInput).expect(409);
  await patch(owner, '/business/settings', businessSettings).expect(200);
  await get(other, '/bills/' + bill._id).expect(404);
  await post(other, '/payments', { billId: bill._id, amountPaise: 1000, method: 'CASH', paidAt: new Date().toISOString() }).expect(404);
  await post(customer, '/payments', { billId: bill._id, amountPaise: 1000, method: 'UPI', paidAt: new Date().toISOString() }).expect(400);
  const rejected = data(await post(customer, '/payments', { billId: bill._id, amountPaise: 1000, method: 'CASH', paidAt: new Date().toISOString() }).expect(201));
  await post(owner, '/payments/' + rejected._id + '/reject', { reason: 'Not received' }).expect(200);
  await post(owner, '/payments/' + rejected._id + '/verify', {}).expect(409);
  expect(data(await get(customer, '/ledger').expect(200)).outstandingPaise).toBe(20000);
  const payment = data(await post(customer, '/payments', { billId: bill._id, amountPaise: 5000, method: 'CASH', paidAt: new Date().toISOString() }).expect(201));
  expect(data(await get(customer, '/ledger').expect(200)).outstandingPaise).toBe(20000);
  const verifies = await Promise.all([post(owner, '/payments/' + payment._id + '/verify', {}), post(owner, '/payments/' + payment._id + '/verify', {})]);
  expect(verifies.map(r => r.status).sort()).toEqual([200,409]);
  await post(owner, '/payments', { billId: bill._id, amountPaise: 16000, method: 'CASH', paidAt: new Date().toISOString() }).expect(409);
  const dispute = data(await post(customer, '/adjustments', { orderId: order._id, reason: 'Incorrect amount' }).expect(201));
  await post(customer, '/adjustments', { orderId: order._id, reason: 'Duplicate open dispute' }).expect(409);
  await post(owner, '/adjustments/' + dispute._id + '/resolve', { reason: 'Above original charge', reductionPaise: 21000 }).expect(409);
  await post(owner, '/adjustments/' + dispute._id + '/resolve', { reason: 'Would create credit', reductionPaise: 16000 }).expect(409);
  expect(data(await get(customer, '/ledger').expect(200)).outstandingPaise).toBe(15000);
  await post(owner, '/adjustments/' + dispute._id + '/resolve', { reason: 'Agreed correction', reductionPaise: 2000 }).expect(200);
  await post(owner, '/adjustments/' + dispute._id + '/resolve', { reason: 'Duplicate', reductionPaise: 2000 }).expect(409);
  const customerLedger = data(await get(customer, '/ledger').expect(200));
  const ownerLedger = data(await get(owner, '/ledger?customerId=' + account.id).expect(200));
  expect(customerLedger.outstandingPaise).toBe(13000);
  expect(ownerLedger.outstandingPaise).toBe(13000);
  expect(customerLedger.unbilledPaise).toBe(0);
  expect(data(await get(customer, '/orders/calendar?year=2025&month=11').expect(200)).days[calendarDate].correctionPaise).toBe(-2000);
  expect(data(await get(customer, '/orders/' + order._id).expect(200)).totalPaise).toBe(20000);
  expect(data(await get(customer, '/orders/calendar?year=2025&month=12').expect(200)).days).toEqual({});

  // Late acknowledged November meal belongs to the next closed billing period.
  const lateDate = '2025-11-11';
  const lateMenu = data(await post(owner, '/menus', { ...menuBody, serviceDate: lateDate,
    opensAt: lateDate + 'T08:00:00Z', cutoffAt: lateDate + 'T11:00:00Z', closesAt: lateDate + 'T14:00:00Z' }).expect(201));
  await post(owner, '/menus/' + lateMenu._id + '/publish', { revision: 0 }).expect(200);
  const lateOrder = data(await post(owner, '/orders', { menuId: lateMenu._id, customerId: account.id, items: [{ offeringId: lateMenu.offerings[0].offeringId, variantId: variant._id, quantity: 1, unitPricePaise: 15000 }] }).expect(201));
  await post(customer, '/orders/' + lateOrder._id + '/actions', { revision: 0, action: 'ACCEPT' }).expect(200);
  await post(owner, '/orders/' + lateOrder._id + '/actions', { revision: 1, action: 'FULFIL' }).expect(200);
  expect(data(await get(customer, '/ledger').expect(200)).unbilledPaise).toBe(15000);
  const lateDispute = data(await post(customer, '/adjustments', { orderId: lateOrder._id, reason: 'Before billing' }).expect(201));
  await post(owner, '/adjustments/' + lateDispute._id + '/resolve', { reason: 'Agreed reduction', reductionPaise: 1000 }).expect(200);
  expect(data(await get(customer, '/ledger').expect(200)).unbilledPaise).toBe(14000);
  const nextBill = data(await post(owner, '/bills/generate', { customerId: account.id, serviceDate: '2025-12-01' }).expect(200));
  expect(nextBill.chargeTotalPaise).toBe(15000);
  expect(nextBill.openingOutstandingPaise).toBe(13000);
  expect(nextBill.orderLines[0].priorPeriod).toBe(true);
  expect(nextBill.orderLines[0].serviceDate).toBe(lateDate);
  expect(data(await get(customer, '/bills/' + nextBill._id).expect(200)).correctionPaise).toBe(-1000);
  const rejectedDispute = data(await post(customer, '/adjustments', { orderId: lateOrder._id, reason: 'Another claim' }).expect(201));
  const rejectedCorrection = data(await post(owner, '/adjustments/' + rejectedDispute._id + '/reject', { reason: 'Original correction resolved the issue' }).expect(200));
  expect(rejectedCorrection.state).toBe('REJECTED');
  await post(owner, '/adjustments/' + rejectedDispute._id + '/resolve', { reason: 'Already reviewed', reductionPaise: 1000 }).expect(409);
  expect(data(await get(customer, '/ledger').expect(200)).outstandingPaise).toBe(27000);
  expect(data(await get(owner, '/ledger?customerId=' + account.id).expect(200)).outstandingPaise).toBe(27000);
  // Two different pending payments cannot both consume the same remaining balance.
  const competing = await Promise.all([1, 2].map(() => post(customer, '/payments', { billId: bill._id, amountPaise: 10000, method: 'CASH', paidAt: new Date().toISOString() })));
  expect(competing.map(r => r.status)).toEqual([201, 201]);
  const competingResults = await Promise.all(competing.map(r => post(owner, '/payments/' + data(r)._id + '/verify', {})));
  expect(competingResults.map(r => r.status).sort()).toEqual([200, 409]);
  expect(data(await get(customer, '/ledger').expect(200)).outstandingPaise).toBe(17000);

  // A customer can place and edit an order during the active local window.
  const currentDate = new Date().toISOString().slice(0, 10);
  const liveMenu = data(await post(owner, '/menus', { ...menuBody, serviceDate: currentDate,
    opensAt: currentDate + 'T00:00:00Z', cutoffAt: currentDate + 'T23:59:59Z', closesAt: currentDate + 'T23:59:59.999Z' }).expect(201));
  expect(data(await get(customer, '/menus/current').expect(200))).toEqual([]);
  expect(data(await get(customer, '/dashboard/activity').expect(200)).menus).toEqual([]);
  const live = data(await post(owner, '/menus/' + liveMenu._id + '/publish', { revision: 0 }).expect(200));
  const copyDate = '2025-10-10';
  const copied = data(await post(owner, '/menus/' + live._id + '/duplicate', { serviceDate: copyDate, mealSessionId: session._id, opensAt: copyDate + 'T08:00:00Z', cutoffAt: copyDate + 'T11:00:00Z', closesAt: copyDate + 'T14:00:00Z' }).expect(201));
  expect(copied.state).toBe('DRAFT');
  const copiedUpdate = { ...menuBody, serviceDate: copyDate, opensAt: copyDate + 'T08:00:00Z', cutoffAt: copyDate + 'T11:00:00Z', closesAt: copyDate + 'T14:00:00Z', revision: copied.revision };
  await patch(owner, '/menus/' + copied._id, copiedUpdate).expect(200);
  await patch(owner, '/menus/' + copied._id, copiedUpdate).expect(409);
  expect(data(await get(customer, '/menus/current').expect(200))).toEqual([
    expect.objectContaining({ _id: live._id, mealSessionName: 'Lunch', orderingEndsAt: live.cutoffAt }),
  ]);
  expect(data(await get(customer, '/dashboard/activity').expect(200)).menus).toEqual([
    expect.objectContaining({ id: live._id, mealSessionName: 'Lunch', orderingEndsAt: live.cutoffAt }),
  ]);
  const liveItem = { offeringId: live.offerings[0].offeringId, variantId: variant._id, quantity: 1, unitPricePaise: 15000 };
  const placed = data(await post(customer, '/orders', { menuId: live._id, items: [liveItem] }).expect(201));
  expect(placed.status).toBe('PLACED');
  const confirmed = data(await post(owner, '/orders/' + placed._id + '/actions', { action: 'CONFIRM', revision: 0 }).expect(200));
  expect(data(await get(owner, '/orders/preparation?serviceDate=' + currentDate).expect(200)).counts['Lunch / Rice / Full']).toBe(1);
  const duplicates = await Promise.all([1, 2].map(() => post(other, '/orders', { menuId: live._id, items: [liveItem] })));
  expect(duplicates.map(r => r.status).sort()).toEqual([201, 409]);
  const otherOrder = data(duplicates.find(r => r.status === 201));
  await post(owner, '/orders/' + otherOrder._id + '/actions', { action: 'REJECT', revision: 0 }).expect(200);
  await post(owner, '/orders/' + otherOrder._id + '/actions', { action: 'CONFIRM', revision: 1 }).expect(409);
  const edited = data(await patch(customer, '/orders/' + placed._id, { revision: confirmed.revision, items: [{ ...liveItem, quantity: 2 }] }).expect(200));
  expect(edited.status).toBe('PLACED');
  expect(edited.totalPaise).toBe(30000);
  await post(owner, '/menus/' + live._id + '/close', { revision: live.revision }).expect(200);
  expect(data(await get(customer, '/dashboard/activity').expect(200)).menus).toEqual([]);
  const proposed = data(await patch(customer, '/orders/' + placed._id, { revision: edited.revision, items: [{ ...liveItem, quantity: 3 }], reason: 'Additional plate' }).expect(200));
  expect(proposed.totalPaise).toBe(30000);
  expect(proposed.changeRequest.totalPaise).toBe(45000);
  await patch(customer, '/orders/' + placed._id, { revision: proposed.revision, items: [liveItem], reason: 'Another request' }).expect(409);
  const approved = data(await post(owner, '/orders/' + placed._id + '/actions', { action: 'APPROVE_CHANGE', revision: proposed.revision }).expect(200));
  expect(approved.totalPaise).toBe(45000);
  expect(approved.status).toBe('CONFIRMED');
  const rejectedChange = data(await patch(customer, '/orders/' + placed._id, { revision: approved.revision, items: [liveItem], reason: 'Reduce plates' }).expect(200));
  const unchanged = data(await post(owner, '/orders/' + placed._id + '/actions', { action: 'REJECT_CHANGE', revision: rejectedChange.revision, reason: 'Already prepared' }).expect(200));
  expect(unchanged.totalPaise).toBe(45000);
  const pending = data(await post(customer, '/orders/' + placed._id + '/actions', { revision: unchanged.revision, action: 'CANCEL', reason: 'Schedule changed' }).expect(200));
  expect(pending.status).toBe('CONFIRMED');
  expect(pending.changeRequest.state).toBe('OPEN');
  const cancelled = data(await post(owner, '/orders/' + placed._id + '/actions', { revision: pending.revision, action: 'APPROVE_CHANGE' }).expect(200));
  expect(cancelled.status).toBe('CANCELLED');
  const [liveYear, liveMonth] = currentDate.split('-');
  const activity = data(await get(customer, '/orders/calendar?year=' + liveYear + '&month=' + liveMonth).expect(200));
  expect(activity.days[currentDate].billablePaise).toBe(0);
  expect(activity.days[currentDate].orders[0].status).toBe('CANCELLED');
  await post(owner, '/menus/' + live._id + '/open', { revision: live.revision + 1 }).expect(200);
  expect(data(await get(customer, '/menus/current').expect(200))).toEqual([
    expect.objectContaining({ _id: live._id, manualOrderingOverride: 'OPEN', orderingEndsAt: live.closesAt }),
  ]);
  const auto = request.agent(app);
  await post(auto, '/auth/register', { ...signup, email: 'auto-' + suffix + '@example.test' }).expect(200);
  await patch(owner, '/business/settings', { ...businessSettings, confirmationMode: 'AUTO' }).expect(200);
  const autoOrder = data(await post(auto, '/orders', { menuId: live._id, items: [liveItem] }).expect(201));
  expect(autoOrder.status).toBe('CONFIRMED');
  await post(auto, '/orders/' + autoOrder._id + '/actions', { revision: 0, action: 'CANCEL' }).expect(200);
  await patch(owner, '/meal-sessions/' + session._id, { name: 'Lunch', active: false, startTime: '08:00', defaultCutoffTime: '11:00', endTime: '14:00' }).expect(200);
  expect(data(await get(other, '/menus/current').expect(200))).toEqual([]);
  await post(other, '/orders', { menuId: live._id, items: [liveItem] }).expect(409);
  await post(owner, '/bills/generate', { customerId: account.id, serviceDate: currentDate }).expect(409);
  await post(customer, '/auth/logout', {}).expect(200);
  await get(customer, '/auth/me').expect(401);
  await post(customer, '/auth/logout', {}).expect(200);
}, 120000);
