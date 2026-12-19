import { expect, it } from 'vitest';
import { initialMenuValues, menuPayload } from '../features/menus/menu-form-utils';
import { choicesWithHistory, initialItems, menuChoices, orderPayload } from '../features/orders/order-form-utils';
import { monthInfo, shiftMonth, fulfilledQuantities } from '../features/calendar/calendar-utils';

it('keeps menu snapshot pricing, UTC instants and edit revision in the API payload', () => {
  const menu = {
    serviceDate: '2026-12-19', mealSessionId: 'lunch', revision: 4,
    opensAt: '2026-12-19T02:30:00.000Z', cutoffAt: '2026-12-19T05:30:00.000Z',
    closesAt: '2026-12-19T08:30:00.000Z',
    offerings: [{
      offeringId: 'dish', name: 'Dal', description: 'Fresh', kind: 'DISH',
      allowedVariants: [{ variantId: 'full', adjustmentPaise: 500 }],
    }],
  };
  const values = initialMenuValues(menu, null, [{ _id: 'lunch', active: true }], 'Asia/Kolkata');
  expect(values.opens).toBe('08:00');
  expect(menuPayload(values, menu, 'Asia/Kolkata')).toEqual({
    serviceDate: menu.serviceDate, mealSessionId: 'lunch', revision: 4,
    opensAt: menu.opensAt, cutoffAt: menu.cutoffAt, closesAt: menu.closesAt,
    offerings: [{ offeringId: 'dish', name: 'Dal', description: 'Fresh', kind: 'DISH', pricePaise: 0, variants: [{ variantId: 'full', adjustmentPaise: 500 }] }],
  });
});

it('preserves historical order items and agreed prices when constructing an edit request', () => {
  const menu = {
    _id: 'menu',
    offerings: [{ offeringId: 'new', name: 'Rice', kind: 'COMBO', pricePaise: 12000 }],
  };
  const order = {
    revision: 2, items: [{
      offeringId: 'old', variantId: null, dishNameSnapshot: 'Dal', quantity: 2, unitPricePaise: 8500,
    }],
  };
  const items = initialItems(order);
  const choices = choicesWithHistory(menuChoices(menu), items, order);
  expect(choices[1]).toEqual({ ...items[0], name: 'Dal' });
  expect(choicesWithHistory(menuChoices(menu), [], order)[1]).toEqual(choices[1]);
  expect(orderPayload({ menu, order, items, instructions: 'Less spice', reason: 'Schedule change' })).toEqual({
    items: [{ offeringId: 'old', variantId: null, quantity: 2, unitPricePaise: 8500 }],
    instructions: 'Less spice', reason: 'Schedule change', revision: 2,
  });
  expect(orderPayload({ menu, customerId: 'customer-one', items, instructions: '' })).toEqual({
    items, instructions: '', menuId: 'menu', customerId: 'customer-one',
  });
});

it('keeps calendar month boundaries and fulfilled-only quantities', () => {
  expect(monthInfo('2024-02').last).toBe(29);
  expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  expect(fulfilledQuantities([
    { status: 'FULFILLED', items: [{ variantNameSnapshot: 'Full', quantity: 2 }] },
    { status: 'CANCELLED', items: [{ variantNameSnapshot: 'Full', quantity: 3 }] },
    { status: 'FULFILLED', items: [{ variantNameSnapshot: null, quantity: 1 }] },
  ])).toEqual({ Full: 2, Combination: 1 });
  expect(fulfilledQuantities([{ status: 'FULFILLED', items: [
    { variantNameSnapshot: 'constructor', quantity: 2 },
    { variantNameSnapshot: '__proto__', quantity: 3 },
    { variantNameSnapshot: 'toString', quantity: 4 },
  ] }])).toEqual(Object.fromEntries([['constructor', 2], ['__proto__', 3], ['toString', 4]]));
});
