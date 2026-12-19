// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthPage } from '../features/auth/auth-page';
import { SettingsPage } from '../features/settings/settings-page';
import { CalendarPage } from '../features/calendar/calendar-page';
import { OrderForm } from '../features/orders/order-form';
import { BillingPage } from '../features/billing/billing-page';
import { PaymentForm } from '../features/billing/payment-form';
import { DisputeCard } from '../features/billing/review-cards';
import { OrdersPage } from '../features/orders/orders-page';
import { RoleLayout } from '../layouts/role-layouts';

const owner = { id: 'owner', name: 'Test owner', role: 'OWNER' };
const business = { _id: 'business', businessName: 'Test kitchen', timezone: 'Asia/Kolkata', operatingDays: [1, 2, 3, 4, 5], billingCycle: 'MONTHLY', confirmationMode: 'MANUAL' };
const reply = (data, status = 200) => new Response(JSON.stringify({ data }), { status });
const failure = (message, status) => new Response(JSON.stringify({ error: { message } }), { status });

function mount(element, initial = '/') {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={cache}><MemoryRouter initialEntries={[initial]}>{element}</MemoryRouter></QueryClientProvider>);
  return cache;
}
beforeEach(() => {
  // jsdom has no layout scrolling, which Radix uses to focus the selected item.
  if (!HTMLElement.prototype.scrollIntoView) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { value: vi.fn(), configurable: true });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('account forms', () => {
  it('submits credentials by clicking Sign in and navigates to the dashboard', async () => {
    const fetchMock = vi.fn(async (url, options) => {
      if (url.endsWith('/auth/me')) return failure('Please sign in.', 401);
      if (url.endsWith('/auth/login')) {
        expect(JSON.parse(options.body)).toEqual({ email: 'owner@example.test', password: 'test-password' });
        return reply(owner);
      }
      throw new Error('Unexpected request: ' + url);
    });
    vi.stubGlobal('fetch', fetchMock);
    const cache = mount(<Routes><Route path="/login" element={<AuthPage />} /><Route path="/dashboard" element={<h1>Dashboard</h1>} /></Routes>, '/login');
    cache.setQueryData(['/previous-account'], { private: true });
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Email'), 'owner@example.test');
    await user.type(screen.getByLabelText('Password'), 'test-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeTruthy();
    expect(cache.getQueryData(['/previous-account'])).toBeUndefined();
    expect(cache.getQueryData(['/auth/me'])).toEqual(owner);
  });
  it('shows field-specific accessible validation errors before sending invalid credentials', async () => {
    const fetchMock = vi.fn(async () => failure('Please sign in.', 401));
    vi.stubGlobal('fetch', fetchMock);
    mount(<AuthPage />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Email'), 'invalid');
    await user.type(screen.getByLabelText('Password'), 'short');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    const email = screen.getByLabelText('Email');
    const password = screen.getByLabelText('Password');
    expect(await screen.findByText('Enter a valid email address.')).toBeTruthy();
    expect(screen.getByText('Use at least 8 characters.')).toBeTruthy();
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(password.getAttribute('aria-invalid')).toBe('true');
    expect(password.getAttribute('aria-describedby')).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url]) => url.endsWith('/auth/login'))).toBe(false);
  });
  it('shows the API error for rejected credentials and allows retry', async () => {
    const fetchMock = vi.fn(async (url) => url.endsWith('/auth/login') ? failure('Invalid email or password.', 401) : failure('Please sign in.', 401));
    vi.stubGlobal('fetch', fetchMock);
    mount(<AuthPage />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Email'), 'owner@example.test');
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Invalid email or password.');
    expect(screen.getByRole('button', { name: 'Sign in' }).disabled).toBe(false);
  });
  it('submits an invitation registration without a client-supplied role', async () => {
    const fetchMock = vi.fn(async (url, options) => {
      if (url.endsWith('/auth/register')) {
        expect(JSON.parse(options.body)).toEqual({ email: 'customer@example.test', password: 'test-password', name: 'Test customer', inviteCode: 'synthetic-invite' });
        return reply({ ...owner, role: 'CUSTOMER' });
      }
      return failure('Please sign in.', 401);
    });
    vi.stubGlobal('fetch', fetchMock);
    mount(<Routes><Route path="/register" element={<AuthPage register />} /><Route path="/dashboard" element={<h1>Dashboard</h1>} /></Routes>, '/register');
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Name'), 'Test customer');
    await user.type(screen.getByLabelText('Email'), 'customer@example.test');
    await user.type(screen.getByLabelText('Password'), 'test-password');
    await user.type(screen.getByLabelText('Invitation code'), 'synthetic-invite');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeTruthy();
  });
});

it('saves business settings and creates a meal session through form submission', async () => {
  const fetchMock = vi.fn(async (url, options) => {
    if (url.endsWith('/business/settings')) {
      if (options.method === 'PATCH') {
        expect(JSON.parse(options.body).businessName).toBe('Updated kitchen');
        return reply({ ...business, businessName: 'Updated kitchen' });
      }
      return reply(business);
    }
    if (url.endsWith('/meal-sessions') && options.method === 'POST') {
      expect(JSON.parse(options.body)).toMatchObject({ name: 'Lunch', active: true });
      return reply({ _id: 'session' }, 201);
    }
    return reply([]);
  });
  vi.stubGlobal('fetch', fetchMock);
  mount(<SettingsPage />);
  const user = userEvent.setup();
  const name = await screen.findByLabelText('Business name');
  await user.clear(name);
  await user.type(name, 'Updated kitchen');
  await user.click(screen.getByRole('button', { name: 'Save settings' }));
  expect(await screen.findByText('Settings saved.')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Add meal session' }));
  await user.type(screen.getByLabelText('Name', { exact: true }), 'Lunch');
  await user.click(screen.getByRole('button', { name: 'Save', exact: true }));
  await waitFor(() => expect(fetchMock.mock.calls.some(([url, options]) => url.endsWith('/meal-sessions') && options.method === 'POST')).toBe(true));
});

it('submits selected quantities and agreed price from the menu', async () => {
  const fetchMock = vi.fn(async (url, options) => {
    expect(url).toContain('/orders');
    expect(JSON.parse(options.body)).toMatchObject({ menuId: 'example-menu', items: [{ offeringId: 'offering', variantId: null, quantity: 2, unitPricePaise: 8000 }] });
    return reply({ _id: 'order' }, 201);
  });
  vi.stubGlobal('fetch', fetchMock);
  mount(<OrderForm menu={{ _id: 'example-menu', offerings: [{ offeringId: 'offering', name: 'Lunch combo', kind: 'COMBO', pricePaise: 8000 }] }} />);
  const user = userEvent.setup();
  const quantity = screen.getByRole('spinbutton', { name: 'Quantity for Lunch combo' });
  await user.clear(quantity);
  await user.type(quantity, '2');
  await user.click(screen.getByRole('button', { name: 'Confirm order' }));
  expect(await screen.findByText('Order saved.')).toBeTruthy();
});

it('selects a day in the meal calendar and shows historical charges and corrections', async () => {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: business.timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const order = { _id: 'order', serviceDate: day, sessionNameSnapshot: 'Lunch', status: 'FULFILLED', source: 'CUSTOMER', acknowledgement: 'NOT_REQUIRED', totalPaise: 8000, correctionPaise: -1000, items: [{ dishNameSnapshot: 'Rice', variantNameSnapshot: 'Full', quantity: 1, unitPricePaise: 8000, lineTotalPaise: 8000 }] };
  vi.stubGlobal('fetch', vi.fn(async url => {
    if (url.includes('/business/settings')) return reply(business);
    if (url.includes('/auth/me')) return reply({ ...owner, role: 'CUSTOMER' });
    if (url.includes('/orders/calendar')) {
      const [year, month] = day.split('-');
      const selectedMonth = new URL(url, 'http://localhost').searchParams;
      return reply({ days: selectedMonth.get('year') === year && Number(selectedMonth.get('month')) === Number(month) ? { [day]: { orders: [order], billablePaise: 8000, correctionPaise: -1000 } } : {} });
    }
    throw new Error('Unexpected request: ' + url);
  }));
  mount(<CalendarPage />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: new RegExp('^' + day + ', 1 orders') }));
  expect(await screen.findByText('Rice · Full')).toBeTruthy();
  expect(screen.getByText('Net billable')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Previous month' }));
  expect(await screen.findByText('No orders on this date.')).toBeTruthy();
});

it('submits a partial payment with an integer paise amount', async () => {
  const bill = { _id: 'bill', periodStart: '2025-11-01', periodEndExclusive: '2025-12-01', chargeTotalPaise: 20000, correctionPaise: -1000, paidPaise: 5000, openingOutstandingPaise: 0, outstandingPaise: 14000, orderLines: [] };
  const fetchMock = vi.fn(async (url, options) => {
    if (url.endsWith('/auth/me')) return reply({ ...owner, role: 'CUSTOMER' });
    if (url.endsWith('/ledger')) return reply({ bills: [bill], outstandingPaise: 14000, unbilledPaise: 0, billedPaise: 20000 });
    if (url.endsWith('/payments') && options.method === 'POST') {
      expect(JSON.parse(options.body)).toMatchObject({ billId: 'bill', amountPaise: 1250, method: 'CASH' });
      return reply({ _id: 'payment', state: 'PENDING' }, 201);
    }
    return reply([]);
  });
  vi.stubGlobal('fetch', fetchMock);
  mount(<BillingPage />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Submit payment' }));
  await user.type(screen.getByRole('spinbutton', { name: /Amount/ }), '12.50');
  await user.click(screen.getByRole('button', { name: 'Submit for verification' }));
  expect(await screen.findByText('Payment recorded.')).toBeTruthy();
});

it('reuses a payment retry key after failure and starts a new receipt after success', async () => {
  const attempts = [];
  vi.stubGlobal('fetch', vi.fn(async (_url, options) => {
    attempts.push(JSON.parse(options.body));
    return attempts.length < 3 ? failure('Connection lost. Retry this payment.', 503) : reply({ state: 'PENDING' }, 201);
  }));
  mount(<PaymentForm bill={{ _id: 'bill', outstandingPaise: 20000 }} timezone="UTC" />);
  const user = userEvent.setup();
  const amount = screen.getByRole('spinbutton', { name: /Amount/ });
  await user.type(amount, '10');
  const submit = screen.getByRole('button', { name: 'Submit for verification' });
  await user.click(submit);
  await screen.findByRole('alert');
  await user.click(submit);
  await waitFor(() => expect(attempts).toHaveLength(2));
  await waitFor(() => expect(submit.disabled).toBe(false));
  await user.click(submit);
  await screen.findByText('Payment recorded.');
  expect(new Set(attempts.map(body => body.idempotencyKey)).size).toBe(1);
  await user.type(amount, '10');
  await user.click(submit);
  await waitFor(() => expect(attempts).toHaveLength(4));
  expect(attempts[3].idempotencyKey).not.toBe(attempts[0].idempotencyKey);
});

it('shows the original meal evidence to the owner reviewing a dispute', async () => {
  vi.stubGlobal('fetch', vi.fn(async url => {
    expect(url).toMatch(/\/orders\/original-meal$/);
    return reply({ serviceDate: '2025-11-10', sessionNameSnapshot: 'Lunch', totalPaise: 20000,
      items: [{ offeringId: 'rice', variantId: null, dishNameSnapshot: 'Rice', quantity: 2, unitPricePaise: 10000, lineTotalPaise: 20000 }] });
  }));
  mount(<DisputeCard dispute={{ _id: 'dispute', orderId: 'original-meal', reason: 'Quantity issue', state: 'OPEN', createdAt: '2025-11-11T00:00:00Z' }} owner timezone="UTC" />);
  expect(await screen.findByText('2025-11-10 · Lunch')).toBeTruthy();
  expect(screen.getByText(/2 × Rice/)).toBeTruthy();
  expect(screen.getByText(/Original meal total:/)).toBeTruthy();
});

it('loads older order pages and keeps existing array responses usable', async () => {
  const record = { _id: 'first', serviceDate: '2025-11-10', sessionNameSnapshot: 'Lunch', status: 'FULFILLED', acknowledgement: 'NOT_REQUIRED', source: 'CUSTOMER', items: [], totalPaise: 10000 };
  vi.stubGlobal('fetch', vi.fn(async url => {
    const next = url.includes('cursor=older');
    return new Response(JSON.stringify({ data: [{ ...record, _id: next ? 'second' : 'first', serviceDate: next ? '2025-10-10' : record.serviceDate }], meta: { nextCursor: next ? null : 'older' } }));
  }));
  mount(<OrdersPage />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Load older orders' }));
  expect(await screen.findByText(/2025-10-10/)).toBeTruthy();
  expect(screen.getByText(/2025-11-10/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Load older orders' })).toBeNull();
});

it('filters the owner calendar by a selected customer', async () => {
  const fetchMock = vi.fn(async url => {
    if (url.endsWith('/business/settings')) return reply(business);
    if (url.endsWith('/customers')) return reply([{ id: 'customer-one', name: 'Test customer', active: true }]);
    if (url.includes('/orders/calendar')) return reply({ days: {} });
    throw new Error('Unexpected request: ' + url);
  });
  vi.stubGlobal('fetch', fetchMock);
  mount(<CalendarPage owner />);
  const user = userEvent.setup();
  const customerFilter = await screen.findByRole('combobox', { name: 'Customer' });
  customerFilter.focus();
  await user.keyboard('{Enter}');
  await screen.findByRole('option', { name: 'Test customer' });
  await user.keyboard('{End}{Enter}');
  await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => url.includes('/orders/calendar') && url.includes('customerId=customer-one'))).toBe(true));
  expect(await screen.findByText('No orders on this date.')).toBeTruthy();
});

it('clears account-scoped query data on successful logout', async () => {
  vi.stubGlobal('fetch', vi.fn(async url => {
    if (url.endsWith('/auth/logout')) return reply(null);
    if (url.endsWith('/business/settings')) return reply(business);
    throw new Error('Unexpected request: ' + url);
  }));
  const cache = mount(<Routes><Route path="/dashboard" element={<RoleLayout user={owner}><h1>Dashboard</h1></RoleLayout>} /><Route path="/login" element={<h1>Sign in</h1>} /></Routes>, '/dashboard');
  cache.setQueryData(['/orders'], [{ _id: 'private-record' }]);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Sign out' }));
  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeTruthy();
  expect(cache.getQueryData(['/orders'])).toBeUndefined();
});

it('shows a calendar API error and recovers on retry', async () => {
  let attempts = 0;
  vi.stubGlobal('fetch', vi.fn(async url => {
    if (url.endsWith('/business/settings')) return reply(business);
    if (url.endsWith('/auth/me')) return reply({ ...owner, role: 'CUSTOMER' });
    if (url.includes('/orders/calendar')) {
      attempts += 1;
      return attempts === 1 ? failure('Calendar temporarily unavailable.', 503) : reply({ days: {} });
    }
    throw new Error('Unexpected request: ' + url);
  }));
  mount(<CalendarPage />);
  const user = userEvent.setup();
  expect((await screen.findAllByRole('alert')).some(element => element.textContent.includes('Calendar temporarily unavailable.'))).toBe(true);
  await user.click(screen.getAllByRole('button', { name: 'Retry' })[0]);
  expect(await screen.findByText('No orders on this date.')).toBeTruthy();
});
