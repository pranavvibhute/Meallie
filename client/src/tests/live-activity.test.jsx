// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { DashboardPage } from '../features/dashboard/dashboard-page';
import { CurrentMenuPage } from '../features/menus/current-menu-page';
import { SettingsPage } from '../features/settings/settings-page';

const day = '2026-12-19';
const customer = { id: 'customer', name: 'Test customer', role: 'CUSTOMER' };
const business = { businessName: 'Test kitchen', timezone: 'Asia/Kolkata', operatingDays: [6], billingCycle: 'MONTHLY', confirmationMode: 'MANUAL' };
const menu = {
  _id: 'menu', mealSessionId: 'session', mealSessionName: 'Lunch', serviceDate: day, state: 'PUBLISHED',
  cutoffAt: day + 'T07:00:00Z', orderingEndsAt: day + 'T07:00:00Z', manualOrderingOverride: 'DEFAULT',
  offerings: [{ offeringId: 'offering', kind: 'COMBO', name: 'Rice and dal', pricePaise: 8000 }],
};
const menuSummary = { ...menu, id: menu._id, offerings: ['Rice and dal'] };
const order = { _id: 'order', serviceDate: day, sessionNameSnapshot: 'Lunch', totalPaise: 8000 };
const reply = data => new Response(JSON.stringify({ data }));

function mount(element) {
  const cache = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, gcTime: Infinity } } });
  render(<QueryClientProvider client={cache}><MemoryRouter>{element}</MemoryRouter></QueryClientProvider>);
}

async function advance(ms) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  await act(async () => { await vi.advanceTimersByTimeAsync(20); });
}

function useTestClock() {
  vi.useFakeTimers();
  focusManager.setFocused(true);
}

afterEach(() => {
  cleanup();
  focusManager.setFocused(undefined);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('picks up a menu published and closed in another session while Today’s menu stays open', async () => {
  useTestClock();
  let menus = [];
  vi.stubGlobal('fetch', vi.fn(async url => {
    if (url.endsWith('/menus/current')) return reply(menus);
    if (url.endsWith('/meal-sessions')) return reply([{ _id: 'session', name: 'Lunch' }]);
    if (url.endsWith('/auth/me')) return reply(customer);
    throw new Error('Unexpected endpoint: ' + url);
  }));
  mount(<CurrentMenuPage />);
  await advance(20);
  expect(screen.getByText('No open menus available.')).toBeTruthy();

  menus = [menu];
  await advance(10_000);
  expect(screen.getByRole('spinbutton', { name: 'Quantity for Rice and dal' })).toBeTruthy();

  menus = [];
  await advance(10_000);
  expect(screen.getByText('No open menus available.')).toBeTruthy();

  focusManager.setFocused(false);
  menus = [menu];
  await advance(10_000);
  expect(screen.getByText('No open menus available.')).toBeTruthy();
  focusManager.setFocused(true);
  await advance(20);
  expect(screen.getByRole('spinbutton', { name: 'Quantity for Rice and dal' })).toBeTruthy();
});

it('updates the dashboard session and active order through confirmation and fulfilment without a reload', async () => {
  useTestClock();
  let activity = { today: day, timezone: business.timezone, counts: {}, menus: [], activeOrders: [] };
  vi.stubGlobal('fetch', vi.fn(async url => {
    if (url.endsWith('/dashboard')) return reply({ ...activity, bills: [], recentPayments: [] });
    if (url.endsWith('/dashboard/activity')) return reply(activity);
    if (url.endsWith('/business/settings')) return reply(business);
    throw new Error('Unexpected endpoint: ' + url);
  }));
  mount(<DashboardPage user={customer} />);
  await advance(20);
  expect(screen.getByText('No open menu right now.')).toBeTruthy();
  expect(screen.getByText('No active orders.')).toBeTruthy();

  activity = { ...activity, menus: [menuSummary], counts: { PLACED: 1 }, activeOrders: [{ ...order, status: 'PLACED' }] };
  await advance(10_000);
  const sessions = within(screen.getByRole('heading', { name: 'Open meal sessions' }).closest('section'));
  const orders = within(screen.getByRole('heading', { name: 'Active orders' }).closest('section'));
  expect(sessions.getByText('Lunch')).toBeTruthy();
  expect(sessions.getByText('Rice and dal')).toBeTruthy();
  expect(orders.getByText('Placed')).toBeTruthy();

  activity = { ...activity, counts: { CONFIRMED: 1 }, activeOrders: [{ ...order, status: 'CONFIRMED' }] };
  await advance(10_000);
  expect(orders.getByText('Confirmed')).toBeTruthy();

  activity = { ...activity, counts: { FULFILLED: 1 }, activeOrders: [] };
  await advance(10_000);
  expect(orders.getByText('No active orders.')).toBeTruthy();
  expect(screen.getByText('Fulfilled')).toBeTruthy();
});

it('uses the rounded shared select for labeled business settings', async () => {
  vi.stubGlobal('fetch', vi.fn(async url => reply(url.endsWith('/business/settings') ? business : [])));
  mount(<SettingsPage />);
  const cycle = await screen.findByRole('combobox', { name: 'Billing cycle' });
  expect(cycle.tagName).toBe('BUTTON');
  expect(cycle.classList.contains('select-trigger')).toBe(true);
  expect(cycle.textContent).toContain('Monthly');
});
