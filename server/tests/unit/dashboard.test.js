import { randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { today } from '../../src/modules/common.js';
import { Business, MealSession, Menu, Order, User } from '../../src/modules/models.js';

const config = {
  NODE_ENV: 'test', CLIENT_ORIGIN: 'http://localhost:5173',
  JWT_SECRET: randomBytes(32).toString('hex'), JWT_EXPIRES_IN: '1h',
};
const app = createApp(config);
const endpoint = '/api/v1/dashboard/activity';
const customerId = 'test-customer';
const cookie = 'meallie_session=' + jwt.sign({ sub: customerId }, config.JWT_SECRET);

afterEach(() => vi.restoreAllMocks());

it('requires authentication and returns only scoped, unresolved orders in dashboard activity', async () => {
  const day = today('UTC');
  const historical = { _id: 'historical', serviceDate: '2020-01-01', status: 'CONFIRMED', acknowledgement: 'PENDING' };
  const fulfilled = { _id: 'fulfilled', serviceDate: day, status: 'FULFILLED', sessionNameSnapshot: 'Lunch' };
  vi.spyOn(User, 'findOne').mockResolvedValue({ id: customerId, role: 'CUSTOMER' });
  vi.spyOn(Business, 'findOne').mockResolvedValue({ timezone: 'UTC', operatingDays: [0, 1, 2, 3, 4, 5, 6] });
  vi.spyOn(MealSession, 'find').mockReturnValue({ select: () => ({ lean: async () => [] }) });
  vi.spyOn(Menu, 'find').mockReturnValue({ sort: () => ({ lean: async () => [] }) });
  const orders = vi.spyOn(Order, 'find').mockReturnValue({ sort: () => ({ lean: async () => [historical, fulfilled] }) });

  await request(app).get(endpoint).expect(401);
  expect(orders).not.toHaveBeenCalled();
  const { body } = await request(app).get(endpoint).set('Cookie', cookie).expect(200);
  expect(orders).toHaveBeenCalledWith({
    customerId,
    $or: [{ serviceDate: day }, { status: { $in: ['PLACED', 'CONFIRMED'] } }],
  });
  expect(body.data).toMatchObject({
    timezone: 'UTC', counts: { CONFIRMED: 0, FULFILLED: 1 }, activeOrders: [historical], menus: [],
  });
  expect(body.data).not.toHaveProperty('bills');
});
