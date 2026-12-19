/* global document, window */
import { test, expect } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import process from 'node:process';
import { once } from 'node:events';
import { URL } from 'node:url';
import { createRequire } from 'node:module';
import { createApp } from '../../../server/src/app.js';
import { connectDatabase } from '../../../server/src/config/database.js';
import { loadLocalEnv } from '../../../server/src/config/env.js';
import { uniqueTestDatabaseUri } from '../../../server/tests/database.js';
import { User, Business, MealSession, Variant, Menu, Order, Bill, Payment, Adjustment } from '../../../server/src/modules/models.js';
const require = createRequire(new URL('../../../server/package.json', import.meta.url));
const bcrypt = require('bcrypt');

const origin = 'http://localhost:5174';
const models = [Adjustment, Payment, Bill, Order, Menu, Variant, MealSession, Business, User];
const syntheticPassword = randomBytes(16).toString('hex');
const ownerEmail = 'owner@example.test';
const customerEmail = 'customer@example.test';
const today = new Date().toISOString().slice(0, 10);
const previousMonth = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 1, 10)).toISOString().slice(0, 10);
let connection, listener, safeToClean = false;

test.beforeAll(async () => {
  loadLocalEnv();
  connection = await connectDatabase(uniqueTestDatabaseUri(process.env));
  for (const model of models) if (await model.exists({})) throw new Error('Browser tests require empty isolated application collections. Existing records retained.');
  safeToClean = true;
  const user = await User.create({ name: 'Demo owner', email: ownerEmail, role: 'OWNER', passwordHash: await bcrypt.hash(syntheticPassword, 4) });
  await Business.create({ ownerId: user.id, timezone: 'UTC', confirmationMode: 'MANUAL', businessName: 'Willow Kitchen' });
  listener = createApp({ NODE_ENV: 'test', CLIENT_ORIGIN: origin, JWT_SECRET: randomBytes(32).toString('hex'), JWT_EXPIRES_IN: '1h' }).listen(3100, 'localhost');
  await once(listener, 'listening');
});

test.afterAll(async () => {
  if (listener) await new Promise(resolve => listener.close(resolve));
  if (connection) {
    try {
      if (safeToClean) for (const model of models) await model.deleteMany({});
    } finally { await connection.close(); }
  }
});

async function capture(page, name) {
  if (process.env.MEALLIE_CAPTURE_SCREENSHOTS !== '1') return;
  await mkdir('../docs/screenshots', { recursive: true });
  await page.screenshot({ path: '../docs/screenshots/' + name + '.png', fullPage: true });
}
async function open(page, path) {
  await page.goto(origin + path);
}
async function choose(page, label, option) {
  await page.getByRole('combobox', { name: label, exact: true }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}
async function acceptConfirmation(page, name) {
  await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
}
async function createMenu(page, date, name, dish = false) {
  await open(page, '/menus');
  await page.getByRole('button', { name: 'New menu' }).click();
  await page.getByLabel('Service date').fill(date);
  const session = page.getByRole('combobox', { name: 'Meal session', exact: true });
  await expect(session).toHaveClass(/select-trigger/);
  await expect(session).toHaveCSS('border-radius', '10px');
  await choose(page, 'Meal session', 'Lunch');
  await page.getByLabel('Dish or combination name').fill(name);
  await page.getByLabel('Description').fill('Fresh home-cooked meal');
  if (dish) {
    await choose(page, 'Offering type', 'Dish with variants');
    await page.getByRole('checkbox', { name: /Full/ }).check();
  } else {
    await page.getByLabel('Price (₹)', { exact: true }).fill('100');
  }
  await page.getByRole('button', { name: 'Save menu' }).click();
  const card = page.locator('section.panel').filter({ hasText: name });
  await expect(card.getByRole('button', { name: 'Publish' })).toBeVisible();
  await card.getByRole('button', { name: 'Publish' }).click();
  await expect(card.getByText('Published', { exact: true })).toBeVisible();
}
async function assertNoHorizontalOverflow(page) {
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  expect(fits).toBe(true);
}

test('owner desktop and customer mobile complete the shared meal and billing workflow', async ({ browser }) => {
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 1, hasTouch: true });
  const owner = await desktop.newPage();
  const customer = await mobile.newPage();

  try {
    await open(owner, '/login');
    await owner.getByLabel('Email').fill(ownerEmail);
    await owner.getByLabel('Password').fill(syntheticPassword);
    await owner.getByRole('button', { name: 'Sign in' }).click();
    await expect(owner.getByRole('heading', { name: 'Operations dashboard' })).toBeVisible();

    await owner.getByRole('link', { name: 'Settings' }).click();
    await owner.getByRole('button', { name: 'Add meal session' }).click();
    await owner.getByLabel('Name', { exact: true }).fill('Lunch');
    await owner.getByLabel('Opens', { exact: true }).fill('00:00');
    await owner.getByLabel('Cutoff', { exact: true }).fill('23:58');
    await owner.getByLabel('Closes', { exact: true }).fill('23:59');
    await owner.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(owner.getByText('Lunch', { exact: true })).toBeVisible();
    await owner.getByRole('button', { name: 'Add plate variant' }).click();
    await owner.getByLabel('Name', { exact: true }).fill('Full');
    await owner.getByLabel('Base price (₹)').fill('100');
    await owner.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(owner.getByText('Full', { exact: true })).toBeVisible();

    await owner.getByRole('link', { name: 'Customers' }).click();
    await owner.getByRole('button', { name: 'Generate invitation' }).click();
    const inviteField = owner.getByLabel('Invitation code');
    await expect(inviteField).toBeVisible();
    const invitation = await inviteField.inputValue();

    await open(customer, '/register');
    await customer.getByLabel('Name').fill('Demo customer');
    await customer.getByLabel('Email').fill(customerEmail);
    await customer.getByLabel('Password').fill(syntheticPassword);
    await customer.getByLabel('Invitation code').fill(invitation);
    await customer.getByRole('button', { name: 'Create account' }).click();
    await expect(customer.getByRole('heading', { name: 'Hello, Demo customer' })).toBeVisible();
    await assertNoHorizontalOverflow(customer);

    await expect(customer.getByText('No open menu right now.')).toBeVisible();
    await createMenu(owner, today, 'Rice and dal', true);
    const openSessions = customer.locator('section.panel').filter({ has: customer.getByRole('heading', { name: 'Open meal sessions' }) });
    await expect(openSessions.getByText('Rice and dal', { exact: true })).toBeVisible({ timeout: 15_000 });
    await createMenu(owner, previousMonth, 'Home-style thali');

    await customer.getByRole('link', { name: 'Today’s menu' }).click();
    await expect(customer.getByText('Rice and dal · Full', { exact: true })).toBeVisible();
    await customer.getByRole('spinbutton', { name: 'Quantity for Rice and dal · Full' }).fill('1');
    await capture(customer, 'customer-menu');
    await customer.getByRole('button', { name: 'Confirm order' }).click();
    await expect(customer.getByText('Order saved.')).toBeVisible();
    await customer.getByRole('link', { name: 'Overview' }).click();
    const activeOrders = customer.locator('section.panel').filter({ has: customer.getByRole('heading', { name: 'Active orders' }) });
    await expect(activeOrders.getByText('Placed', { exact: true })).toBeVisible();
    await open(owner, '/orders');
    const liveOrder = owner.locator('section.panel').filter({ hasText: 'Rice and dal' });
    await liveOrder.getByRole('button', { name: 'Confirm', exact: true }).click();
    await expect(liveOrder.getByText('Confirmed', { exact: true })).toBeVisible();
    await expect(activeOrders.getByText('Confirmed', { exact: true })).toBeVisible({ timeout: 15_000 });
    // A customer can request a quantity change after explicit closure.
    await customer.getByRole('link', { name: 'Today’s menu' }).click();
    await expect(customer.getByText('Rice and dal · Full', { exact: true })).toBeVisible();
    await open(owner, '/menus');
    const currentMenu = owner.locator('section.panel').filter({ hasText: 'Rice and dal' });
    await currentMenu.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(currentMenu.getByText('Ordering override: CLOSED')).toBeVisible();
    await expect(customer.getByText('No open menus available.')).toBeVisible({ timeout: 15_000 });
    await customer.getByRole('link', { name: 'My orders' }).click();
    const customerLiveOrder = customer.locator('section.panel').filter({ hasText: 'Rice and dal' });
    await customerLiveOrder.getByRole('button', { name: 'Edit order' }).click();
    await customerLiveOrder.getByRole('spinbutton', { name: 'Quantity for Rice and dal · Full' }).fill('2');
    await customerLiveOrder.getByLabel('Reason for change (required after cutoff)').fill('One additional plate');
    await customerLiveOrder.getByRole('button', { name: 'Review price & submit changes' }).click();
    await expect(customerLiveOrder.getByText('Edit request · Open')).toBeVisible();
    await open(owner, '/orders');
    await liveOrder.getByRole('button', { name: 'Approve change' }).click();
    await acceptConfirmation(owner, 'Approve change');
    await expect(liveOrder.getByText('Edit request · Approved')).toBeVisible();
    await owner.getByRole('link', { name: 'Preparation' }).click();
    await expect(owner.getByText('Lunch / Rice and dal / Full')).toBeVisible();
    await expect(owner.getByText('2 plates')).toBeVisible();
    await capture(owner, 'owner-preparation');
    await owner.getByRole('button', { name: 'Mark fulfilled' }).click();
    await acceptConfirmation(owner, 'Mark fulfilled');
    await expect(owner.getByText('Fulfilled', { exact: true })).toBeVisible();
    await expect(customerLiveOrder.getByText('Fulfilled', { exact: true })).toBeVisible({ timeout: 15_000 });

    await owner.getByRole('link', { name: 'Record meal' }).click();
    await choose(owner, 'Customer', 'Demo customer');
    await choose(owner, 'Published menu', previousMonth + ' · Lunch');
    await owner.getByRole('spinbutton', { name: 'Quantity for Home-style thali' }).fill('2');
    await owner.getByRole('button', { name: 'Confirm order' }).click();
    await expect(owner.getByText('Order saved.')).toBeVisible();

    await open(customer, '/orders');
    const historical = customer.locator('section.panel').filter({ hasText: 'Home-style thali' });
    await historical.getByRole('button', { name: 'Acknowledge meal' }).click();
    await expect(historical.getByText('Source: Owner · Acknowledgement: Accepted')).toBeVisible();
    await open(owner, '/orders');
    const ownerHistorical = owner.locator('section.panel').filter({ hasText: 'Home-style thali' });
    await ownerHistorical.getByRole('button', { name: 'Mark fulfilled' }).click();
    await acceptConfirmation(owner, 'Mark fulfilled');
    await expect(ownerHistorical.getByText('Fulfilled', { exact: true })).toBeVisible();

    await open(owner, '/billing');
    await choose(owner, 'Customer', 'Demo customer');
    await owner.getByLabel('Date within closed billing period').fill(previousMonth);
    await owner.getByRole('button', { name: 'Generate bill' }).click();
    await expect(owner.getByText('Finalized bill available below.')).toBeVisible();
    await expect(owner.getByRole('button', { name: 'View itemized bill' })).toBeVisible();

    await open(customer, '/billing');
    await customer.getByRole('button', { name: 'Submit payment' }).click();
    await expect(customer.getByRole('combobox', { name: 'Method' })).toHaveCSS('border-radius', '10px');
    await customer.getByRole('spinbutton', { name: 'Amount (₹)' }).fill('50');
    await customer.getByRole('button', { name: 'Submit for verification' }).click();
    await expect(customer.getByText('Payment recorded.')).toBeVisible();

    await open(owner, '/billing');
    await owner.getByRole('button', { name: 'Payments', exact: true }).click();
    await owner.getByRole('button', { name: 'Verify', exact: true }).click();
    await acceptConfirmation(owner, 'Verify payment');
    await expect(owner.getByText('Verified', { exact: true })).toBeVisible();

    await open(customer, '/orders');
    await historical.getByLabel('Dispute reason').fill('One component was missing.');
    await historical.getByRole('button', { name: 'Submit dispute' }).click();
    await expect(historical.getByText('Saved.', { exact: true })).toBeVisible();
    await open(owner, '/billing');
    await owner.getByRole('button', { name: 'Disputes', exact: true }).click();
    await owner.getByLabel('Resolution rationale').fill('Agreed missing component');
    await owner.getByLabel('Reduction (₹)').fill('20');
    await owner.getByRole('button', { name: 'Approve correction' }).click();
    await acceptConfirmation(owner, 'Approve correction');
    await expect(owner.getByText('Approved', { exact: true })).toBeVisible();

    await open(owner, '/dashboard');
    await expect(owner.getByText('Outstanding balance').locator('..')).toContainText('₹130.00');
    await expect(owner.getByText('Unbilled meals').locator('..')).toContainText('₹200.00');
    await assertNoHorizontalOverflow(owner);
    await capture(owner, 'owner-dashboard');
    await open(customer, '/billing');
    await expect(customer.getByText('Outstanding balance').locator('..')).toContainText('₹130.00');
    await expect(customer.getByText('Unbilled meals').locator('..')).toContainText('₹200.00');
    await customer.getByRole('button', { name: 'View itemized bill' }).click();
    await expect(customer.getByText(/Home-style thali/)).toBeVisible();
    await assertNoHorizontalOverflow(customer);
    await capture(customer, 'customer-bill');

    await open(customer, '/history');
    await customer.getByRole('button', { name: 'Previous month' }).click();
    await customer.getByRole('button', { name: new RegExp('^' + previousMonth + ',') }).click();
    await expect(customer.getByText('Net billable').locator('..')).toContainText('₹180.00');
    await assertNoHorizontalOverflow(customer);
    await capture(customer, 'customer-calendar');

    await open(owner, '/history');
    await choose(owner, 'Customer', 'Demo customer');
    await owner.getByRole('button', { name: 'Previous month' }).click();
    await owner.getByRole('button', { name: new RegExp('^' + previousMonth + ',') }).click();
    await expect(owner.getByText('Net billable').locator('..')).toContainText('₹180.00');
    await capture(owner, 'owner-calendar');

    await customer.getByRole('button', { name: 'Sign out' }).click();
    await expect(customer.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
    await open(customer, '/orders');
    await expect(customer.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
    await owner.getByRole('button', { name: 'Sign out' }).click();
    await expect(owner.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  } finally {
    await mobile.close();
    await desktop.close();
  }
});
