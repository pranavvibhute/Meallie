import mongoose from 'mongoose';
import { expect, it } from 'vitest';
import { Order, Payment, Menu, Adjustment } from '../../src/modules/models.js';

const ref = () => new mongoose.Types.ObjectId();
const item = { offeringId: 'historical-offering', variantId: null, dishNameSnapshot: 'Rice', quantity: 2, unitPricePaise: 1000, lineTotalPaise: 2000 };
const order = () => ({ customerId: ref(), menuId: ref(), mealSessionId: ref(), sessionNameSnapshot: 'Lunch', serviceDate: '2025-11-10', items: [item], totalPaise: 2000, status: 'CONFIRMED', source: 'CUSTOMER', acknowledgement: 'NOT_REQUIRED', createdById: ref() });
const payment = () => ({ customerId: ref(), billId: ref(), submittedById: ref(), amountPaise: 1000, method: 'CASH', state: 'PENDING', paidAt: new Date(), recordedAt: new Date() });

it('accepts valid historical snapshots without requiring newly introduced audit fields', async () => {
  await expect(new Order(order()).validate()).resolves.toBeUndefined();
  await expect(new Payment(payment()).validate()).resolves.toBeUndefined();
  const record = new Order({ ...order(), changeRequest: { kind: 'CANCEL', state: 'REJECTED', reason: 'Schedule', requestedAt: new Date() } });
  await expect(record.validate()).resolves.toBeUndefined();
  expect(record.items[0].toObject()).toEqual({ ...item, variantNameSnapshot: null });
});

it('rejects unsupported order lifecycle values and invalid embedded prices and quantities', async () => {
  for (const invalid of [{ status: 'UNKNOWN' }, { acknowledgement: 'YES' }, { source: 'SCRIPT' },
    { items: [{ ...item, quantity: -1 }] }, { items: [{ ...item, unitPricePaise: 'invalid' }] },
    { items: [{ ...item, lineTotalPaise: 1 }] }, { items: [] }, { totalPaise: 1 }]) {
    await expect(new Order({ ...order(), ...invalid }).validate()).rejects.toBeInstanceOf(mongoose.Error.ValidationError);
  }
});

it('rejects zero, fractional and invalid-state payments and positive corrections', async () => {
  for (const invalid of [{ amountPaise: 0 }, { amountPaise: 0.5 }, { method: 'OTHER' }, { state: 'PAID' }]) {
    await expect(new Payment({ ...payment(), ...invalid }).validate()).rejects.toBeInstanceOf(mongoose.Error.ValidationError);
  }
  await expect(new Adjustment({ orderId: ref(), customerId: ref(), requestedBy: ref(), signedAmountPaise: 1 }).validate()).rejects.toBeInstanceOf(mongoose.Error.ValidationError);
});

it('validates embedded menu prices and states', async () => {
  const record = new Menu({ serviceDate: '2025-11-10', mealSessionId: ref(), opensAt: new Date(), cutoffAt: new Date(), closesAt: new Date(), state: 'INVALID', offerings: [{ offeringId: 'old', name: 'Rice', kind: 'COMBO', pricePaise: -1 }] });
  await expect(record.validate()).rejects.toBeInstanceOf(mongoose.Error.ValidationError);
});
