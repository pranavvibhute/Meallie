import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { readEnv } from '../../src/config/env.js';
import { isolatedDatabaseUri, uniqueTestDatabaseUri } from '../database.js';
import { handleError } from '../../src/middleware/errors.js';

const app = createApp();
const testUri = 'mongodb://localhost/meallie_test';

describe('API foundation', () => {
  it('returns a non-sensitive health response with security headers', async () => {
    const response = await request(app).get('/api/v1/health').expect(200);
    expect(response.body).toEqual({ data: { status: 'ok' } });
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(response.headers['x-request-id']).toMatch(/^[a-f0-9-]{36}$/);
  });

  it('returns the standard error for unknown resources', async () => {
    const response = await request(app).get('/api/v1/missing').expect(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('returns a safe error for malformed JSON', async () => {
    const response = await request(app)
      .post('/api/v1/missing')
      .type('json')
      .send('{"privatePayload":')
      .expect(400);
    expect(response.body.error.code).toBe('INVALID_JSON');
    expect(response.text).not.toContain('privatePayload');
  });

  it('rejects oversized JSON', async () => {
    const response = await request(app)
      .post('/api/v1/missing')
      .send({ value: 'x'.repeat(33_000) })
      .expect(413);
    expect(response.body.error.code).toBe('BODY_TOO_LARGE');
  });

  it('reports invalid environment field names without values', () => {
    expect(() => readEnv({ MONGODB_URI: 'invalid-value', JWT_SECRET: 'short-value' }))
      .toThrow(/^Missing or invalid environment configuration: MONGODB_URI, JWT_SECRET$/);
  });
});

describe('test database isolation', () => {
  it('allocates disjoint namespaces to competing processes and preserves URI options', () => {
    const env = { TEST_MONGODB_URI: testUri + '?retryWrites=true', MONGODB_URI: 'mongodb://localhost/meallie' };
    const first = new URL(uniqueTestDatabaseUri(env));
    const second = new URL(uniqueTestDatabaseUri(env));
    expect(first.pathname).toMatch(/^\/meallie_[a-f0-9]{24}_test$/);
    expect(first.pathname).not.toBe(second.pathname);
    expect(first.searchParams.get('retryWrites')).toBe('true');
    expect(() => uniqueTestDatabaseUri({ ...env, TEST_MONGODB_URI: env.MONGODB_URI })).toThrow('ending in _test');
  });
  it('accepts a separately named test database', () => {
    expect(isolatedDatabaseUri({
      MONGODB_URI: 'mongodb://localhost/meallie',
      TEST_MONGODB_URI: testUri,
    })).toBe(testUri);
  });

  it('requires an explicit test database instead of falling back to the app database', () => {
    expect(() => isolatedDatabaseUri({ MONGODB_URI: testUri })).toThrow('Set TEST_MONGODB_URI');
    expect(() => isolatedDatabaseUri({ TEST_MONGODB_URI: 'mongodb://localhost' })).toThrow('ending in _test');
    expect(() => isolatedDatabaseUri({ TEST_MONGODB_URI: 'mongodb://localhost/demo' })).toThrow('ending in _test');
  });

  it('rejects the application database name even when its URI differs', () => {
    expect(() => isolatedDatabaseUri({
      MONGODB_URI: 'mongodb://localhost:27018/meallie_test',
      TEST_MONGODB_URI: testUri,
    })).toThrow('refuse');
  });
});

it('logs unexpected failures with safe request context and no private payload', () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const response = { headersSent: false, status: vi.fn().mockReturnThis(), json: vi.fn() };
    const request = { requestId: 'test-request', method: 'POST', route: { path: '/payments/:id' },
      body: { reference: 'private receipt' }, originalUrl: '/payments/private?secret=value' };
    handleError(new Error('credential=private'), request, response, vi.fn());
    expect(JSON.parse(log.mock.calls[0][0])).toEqual({ event: 'request_failed', requestId: 'test-request', method: 'POST', route: '/payments/:id', category: 'unexpected' });
    expect(response.json.mock.calls[0][0].error.requestId).toBe('test-request');
    expect(JSON.stringify([...log.mock.calls, ...response.json.mock.calls])).not.toContain('private');
  } finally { log.mockRestore(); }
});

describe('authentication protections', () => {
  it('rejects untrusted origins and rate-limits repeated invalid login attempts', async () => {
    const origin = 'http://localhost:5173';
    const secured = createApp({ NODE_ENV: 'test', CLIENT_ORIGIN: origin, JWT_SECRET: randomBytes(32).toString('hex'), JWT_EXPIRES_IN: '1h' });
    await request(secured).post('/api/v1/auth/login').set('Origin', 'http://untrusted.example.test').send({}).expect(403);
    for (let attempt = 0; attempt < 20; attempt++) {
      await request(secured).post('/api/v1/auth/login').set('Origin', origin).send({}).expect(400);
    }
    await request(secured).post('/api/v1/auth/login').set('Origin', origin).send({}).expect(429);
  });
});
