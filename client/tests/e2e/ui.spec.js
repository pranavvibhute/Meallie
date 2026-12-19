/* global document, window */
import { test, expect } from '@playwright/test';
import { URL } from 'node:url';

const origin = 'http://localhost:5174';
const day = new Date().toISOString().slice(0, 10);
const business = { _id: 'business', businessName: 'Willow Kitchen', timezone: 'UTC', operatingDays: [0, 1, 2, 3, 4, 5, 6], billingCycle: 'MONTHLY', confirmationMode: 'MANUAL' };
const customers = [
  { id: 'customer-one', name: 'Demo customer', email: 'customer@example.test', active: true },
  { id: 'customer-two', name: 'Another customer with a longer display name', email: 'another@example.test', active: true },
];
const session = { _id: 'lunch', name: 'Lunch', active: true, startTime: '08:00', defaultCutoffTime: '11:00', endTime: '14:00' };
const variant = { _id: 'full', name: 'Full', active: true, basePricePaise: 10000 };
const menu = { _id: 'menu', mealSessionId: 'lunch', mealSessionName: 'Lunch', serviceDate: day, state: 'PUBLISHED', opensAt: day + 'T08:00:00Z', cutoffAt: day + 'T11:00:00Z', closesAt: day + 'T14:00:00Z', orderingEndsAt: day + 'T11:00:00Z', manualOrderingOverride: 'DEFAULT', offerings: [{ offeringId: 'rice', kind: 'COMBO', name: 'Rice and dal', description: 'Fresh home-cooked meal', pricePaise: 10000 }] };
const line = { dishNameSnapshot: 'Rice and dal', quantity: 2, unitPricePaise: 10000, lineTotalPaise: 20000, variantNameSnapshot: 'Full' };
const order = { _id: 'order', customerId: 'customer-one', serviceDate: day, sessionNameSnapshot: 'Lunch', status: 'FULFILLED', acknowledgement: 'NOT_REQUIRED', source: 'CUSTOMER', totalPaise: 20000, correctionPaise: -2000, items: [line] };
const pendingOrder = { ...order, _id: 'pending-order', status: 'CONFIRMED', correctionPaise: 0 };
const bill = { _id: 'bill', customerId: 'customer-one', periodStart: '2026-11-01', periodEndExclusive: '2026-12-01', chargeTotalPaise: 20000, openingOutstandingPaise: 0, correctionPaise: -2000, paidPaise: 5000, outstandingPaise: 13000, orderLines: [{ orderId: 'order', serviceDate: '2026-11-10', sessionName: 'Lunch', items: [line], orderTotalPaise: 20000 }] };
const payment = { _id: 'payment', customerId: 'customer-one', billId: 'bill', amountPaise: 5000, method: 'CASH', state: 'PENDING', paidAt: day + 'T00:00:00Z' };
const ledger = { bills: [bill], outstandingPaise: 13000, unbilledPaise: 20000, billedPaise: 20000 };
const activity = { today: day, timezone: 'UTC', counts: { PLACED: 0, CONFIRMED: 1, FULFILLED: 1, CANCELLED: 0, REJECTED: 0 }, menus: [{ ...menu, id: 'menu', offerings: ['Rice and dal'] }], activeOrders: [pendingOrder] };
const dashboard = { ...ledger, ...activity, preparation: { 'Lunch / Rice and dal / Full': 2 }, sessionCounts: { Lunch: { CONFIRMED: 1, FULFILLED: 1 } }, customers: 2, recentPayments: [payment] };

async function fixture(page, role) {
  const writes = [];
  let profile = { ...business };
  await page.route('**/api/v1/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api/v1', '');
    const payloads = {
      '/auth/me': { id: role === 'OWNER' ? 'owner' : customers[0].id, name: role === 'OWNER' ? 'Demo owner' : customers[0].name, role },
      '/business/settings': profile, '/meal-sessions': [session], '/meal-variants': [variant], '/customers': customers,
      '/menus': [menu], '/menus/current': [menu], '/orders': [order, pendingOrder], '/orders/preparation': { counts: dashboard.preparation, orders: [pendingOrder] },
      '/orders/calendar': { days: { [day]: { orders: [order], billablePaise: 20000, correctionPaise: -2000 } } },
      '/ledger': ledger, '/payments': [payment], '/adjustments': role === 'OWNER' ? [{ _id: 'dispute', orderId: order._id, customerId: 'customer-one', state: 'OPEN', reason: 'Please review the original quantity', createdAt: day + 'T00:00:00Z' }] : [],
      '/orders/order': order, '/dashboard': dashboard, '/dashboard/activity': activity,
    };
    if (request.method() !== 'GET') {
      const body = request.postDataJSON();
      writes.push({ path, body });
      if (path === '/business/settings') profile = { ...profile, ...body };
      return route.fulfill({ json: { data: path === '/business/settings' ? profile : {} } });
    }
    return route.fulfill({ json: { data: payloads[path] ?? [] } });
  });
  return writes;
}

async function open(page, path, heading) {
  await page.goto(origin + path);
  await expect(page.getByRole('heading', { name: heading, exact: true, level: 1 })).toBeVisible();
}
async function inspectDropdown(page, label, option) {
  const trigger = page.getByRole('combobox', { name: label, exact: true });
  await expect(trigger).toHaveCSS('border-radius', '10px');
  await trigger.click();
  const listbox = page.getByRole('listbox');
  await expect(listbox).toBeVisible();
  await expect(listbox).toHaveCSS('border-radius', '12px');
  await expect(listbox).toHaveCSS('background-color', 'rgb(255, 253, 248)');
  await expect(page.getByRole('option', { name: option, exact: true })).toBeVisible();
  return { trigger, listbox };
}
async function noOverflow(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
}

test('frontend-only inspection of owner controls, menus, calendar and confirmation dialog', async ({ browser }, info) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  try {
    const writes = await fixture(page, 'OWNER');
    await open(page, '/dashboard', 'Operations dashboard');
    await expect(page.getByText('Outstanding balance')).toBeVisible();
    await page.screenshot({ path: info.outputPath('owner-dashboard.png') });
    await open(page, '/settings', 'Business settings');
    const { trigger } = await inspectDropdown(page, 'Billing cycle', 'Weekly (Monday–Sunday)');
    await page.screenshot({ path: info.outputPath('owner-settings-dropdown.png'), animations: 'disabled' });
    await expect(page.getByRole('option', { name: 'Monthly', exact: true })).toBeFocused();
    await page.keyboard.press('End');
    await expect(page.getByRole('option', { name: 'Weekly (Monday–Sunday)', exact: true })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(trigger).toContainText('Weekly');
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByText('Settings saved.')).toBeVisible();
    expect(writes.some(write => write.path === '/business/settings' && write.body.billingCycle === 'WEEKLY')).toBe(true);

    await open(page, '/menus', 'Daily menus');
    await page.getByRole('button', { name: 'New menu' }).click();
    await inspectDropdown(page, 'Offering type', 'Dish with variants');
    await page.screenshot({ path: info.outputPath('owner-menu-dropdown.png') });
    await page.getByRole('option', { name: 'Dish with variants', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: /Full/ })).toBeVisible();

    await open(page, '/orders', 'Orders');
    await inspectDropdown(page, 'Status', 'Confirmed');
    await page.screenshot({ path: info.outputPath('owner-status-dropdown.png') });
    await page.getByRole('option', { name: 'Confirmed', exact: true }).click();
    await page.getByRole('button', { name: 'Mark fulfilled' }).click();
    const dialog = page.getByRole('dialog', { name: 'Mark fulfilled' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveCSS('border-radius', '16px');
    await page.screenshot({ path: info.outputPath('owner-confirmation.png') });
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    expect(writes.some(write => write.path.includes('/orders/'))).toBe(false);
    await page.getByRole('button', { name: 'Mark fulfilled' }).click();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await page.getByRole('button', { name: 'Mark fulfilled' }).click();
    await dialog.getByRole('button', { name: 'Mark fulfilled', exact: true }).click();
    await expect(page.getByText('Saved.', { exact: true })).toBeVisible();
    expect(writes.filter(write => write.path === '/orders/pending-order/actions')).toHaveLength(1);
    expect(writes.find(write => write.path === '/orders/pending-order/actions').body.action).toBe('FULFIL');

    await open(page, '/history', 'Meal history');
    await inspectDropdown(page, 'Customer', 'Another customer with a longer display name');
    await page.screenshot({ path: info.outputPath('owner-calendar-dropdown.png') });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('owner-calendar.png') });
    await noOverflow(page);
    await open(page, '/preparation', 'Kitchen preparation');
    await inspectDropdown(page, 'Session', 'Lunch');
    await page.keyboard.press('Escape');
    await open(page, '/customers', 'Customers');
    await expect(page.getByText('Demo customer', { exact: true })).toBeVisible();
    await open(page, '/billing', 'Billing & payments');
    await inspectDropdown(page, 'Customer', 'Demo customer');
    await page.keyboard.press('Escape');
    await page.screenshot({ path: info.outputPath('owner-billing.png') });
    await page.getByRole('button', { name: 'Disputes', exact: true }).click();
    await expect(page.getByText('Original meal total: ₹200.00')).toBeVisible();
    await expect(page.getByText('Please review the original quantity')).toBeVisible();
    await noOverflow(page);
    await page.screenshot({ path: info.outputPath('owner-dispute-review.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, '/settings', 'Business settings');
    await noOverflow(page);
    await page.screenshot({ path: info.outputPath('owner-mobile-settings.png'), fullPage: true });
    await noOverflow(page);
  } finally { await context.close(); }
});

test('frontend-only inspection of customer mobile payment dropdown, menu and history', async ({ browser }, info) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const page = await context.newPage();
  try {
    const writes = await fixture(page, 'CUSTOMER');
    await open(page, '/dashboard', 'Hello, Demo customer');
    await expect(page.getByText('Outstanding balance')).toBeVisible();
    await page.screenshot({ path: info.outputPath('customer-dashboard.png'), fullPage: true });
    await noOverflow(page);
    await open(page, '/menu', 'Today’s menu');
    await expect(page.getByRole('spinbutton', { name: 'Quantity for Rice and dal' })).toBeVisible();
    await page.screenshot({ path: info.outputPath('customer-menu.png'), fullPage: true });
    await noOverflow(page);
    await open(page, '/orders', 'My orders');
    await inspectDropdown(page, 'Status', 'Fulfilled');
    await page.screenshot({ path: info.outputPath('customer-status-dropdown.png') });
    await page.getByRole('option', { name: 'Fulfilled', exact: true }).click();
    await open(page, '/history', 'Meal history');
    await expect(page.getByText('Net billable')).toBeVisible();
    await page.screenshot({ path: info.outputPath('customer-calendar.png'), fullPage: true });
    await noOverflow(page);
    await open(page, '/billing', 'My bills & payments');
    await page.getByRole('button', { name: 'Submit payment' }).click();
    const { trigger } = await inspectDropdown(page, 'Method', 'UPI');
    await page.screenshot({ path: info.outputPath('customer-payment-dropdown.png'), animations: 'disabled' });
    await page.getByRole('option', { name: 'UPI', exact: true }).click();
    await expect(trigger).toContainText('UPI');
    await page.getByLabel('UPI reference').fill('synthetic-reference');
    await page.getByLabel('Amount (₹)').fill('20');
    await page.getByRole('button', { name: 'Submit for verification' }).click();
    await expect(page.getByText('Payment recorded.')).toBeVisible();
    expect(writes.some(write => write.path === '/payments' && write.body.method === 'UPI' && write.body.amountPaise === 2000)).toBe(true);
    await page.screenshot({ path: info.outputPath('customer-payment-success.png'), fullPage: true });
    await page.setViewportSize({ width: 1280, height: 900 });
    await open(page, '/dashboard', 'Hello, Demo customer');
    await noOverflow(page);
    await noOverflow(page);
  } finally { await context.close(); }
});
