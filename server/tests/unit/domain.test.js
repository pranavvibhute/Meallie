import { describe, expect, it, vi } from 'vitest';
import { today } from '../../src/modules/common.js';
import { periodFor } from '../../src/modules/finance.js';
import { currentMenus, isOpen, priceItems } from '../../src/modules/orders.js';
import { MealSession, Menu } from '../../src/modules/models.js';

describe('business-local calendar', () => {
  it('uses local service dates across midnight and month boundaries', () => {
    const instant = new Date('2026-01-31T18:30:00Z');
    expect(today('Asia/Kolkata', instant)).toBe('2026-02-01');
    expect(today('UTC', instant)).toBe('2026-01-31');
    expect(periodFor('2026-02-01', 'MONTHLY')).toEqual({ periodStart: '2026-02-01', periodEndExclusive: '2026-03-01' });
    expect(periodFor('2026-01-01', 'WEEKLY')).toEqual({ periodStart: '2025-12-29', periodEndExclusive: '2026-01-05' });
    expect(periodFor('2024-02-29', 'MONTHLY')).toEqual({ periodStart: '2024-02-01', periodEndExclusive: '2024-03-01' });
  });
  it('honors cutoff and manual override only inside the active session', () => {
    const menu = { serviceDate: '2026-02-01', state: 'PUBLISHED', manualOrderingOverride: 'DEFAULT', opensAt: new Date('2026-02-01T02:30:00Z'), cutoffAt: new Date('2026-02-01T05:30:00Z'), closesAt: new Date('2026-02-01T08:30:00Z') };
    const business = { timezone: 'Asia/Kolkata', operatingDays: [0, 1, 2, 3, 4, 5, 6] };
    expect(isOpen(menu, business, menu.opensAt)).toBe(true);
    expect(isOpen(menu, business, menu.cutoffAt)).toBe(false);
    expect(isOpen({ ...menu, manualOrderingOverride: 'OPEN' }, business, menu.cutoffAt)).toBe(true);
    expect(isOpen({ ...menu, manualOrderingOverride: 'OPEN' }, business, menu.closesAt)).toBe(false);
    expect(isOpen({ ...menu, manualOrderingOverride: 'CLOSED' }, business, menu.opensAt)).toBe(false);
    expect(isOpen({ ...menu, state: 'DRAFT' }, business, menu.opensAt)).toBe(false);
    expect(isOpen(menu, { ...business, operatingDays: [1] }, menu.opensAt)).toBe(false);
  });
  it('looks up active sessions by business date and returns the effective ordering deadline', async () => {
    const business = { timezone: 'Asia/Kolkata', operatingDays: [0] };
    const now = new Date('2026-01-31T18:45:00Z');
    const menu = {
      _id: 'overridden', state: 'PUBLISHED', mealSessionId: 'active-session', serviceDate: '2026-02-01',
      opensAt: new Date('2026-01-31T18:30:00Z'), cutoffAt: new Date('2026-01-31T18:40:00Z'),
      closesAt: new Date('2026-01-31T19:30:00Z'), manualOrderingOverride: 'OPEN',
    };
    const sessions = vi.spyOn(MealSession, 'find').mockReturnValue({
      select: () => ({ lean: async () => [{ _id: 'active-session', name: 'Dinner' }] }),
    });
    const menus = vi.spyOn(Menu, 'find').mockReturnValue({
      sort: () => ({ lean: async () => [menu, { ...menu, _id: 'past-cutoff', manualOrderingOverride: 'DEFAULT' }] }),
    });
    try {
      expect(await currentMenus(business, now)).toEqual([
        { ...menu, mealSessionName: 'Dinner', orderingEndsAt: menu.closesAt },
      ]);
      expect(sessions).toHaveBeenCalledWith({ active: true });
      expect(menus).toHaveBeenCalledWith({ serviceDate: '2026-02-01', state: 'PUBLISHED', mealSessionId: { $in: ['active-session'] } });
    } finally {
      sessions.mockRestore();
      menus.mockRestore();
    }
  });
});

describe('price snapshots', () => {
  const menu = { offerings: [{ offeringId: 'combo', name: 'Combo', kind: 'COMBO', pricePaise: 10000 }] };
  const item = { offeringId: 'combo', variantId: null, quantity: 2, unitPricePaise: 10000 };
  it('preserves an unchanged historical line and validates changed quantities at the new price', () => {
    const original = priceItems(menu, [item]);
    const revised = { offerings: [{ ...menu.offerings[0], name: 'New combo', pricePaise: 12000 }] };
    expect(priceItems(revised, [item], original)).toEqual(original);
    expect(() => priceItems(revised, [{ ...item, quantity: 3 }], original)).toThrow('Menu price changed');
    expect(priceItems(revised, [{ ...item, quantity: 3, unitPricePaise: 12000 }], original)[0]).toMatchObject({ dishNameSnapshot: 'New combo', lineTotalPaise: 36000 });
  });
  it('rejects duplicate offerings and mismatched plate variants', () => {
    expect(() => priceItems(menu, [item, item])).toThrow('Duplicate order item');
    expect(() => priceItems(menu, [{ ...item, variantId: 'wrong' }])).toThrow('Unavailable offering');
  });
});
