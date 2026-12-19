import { Router } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { User, Business, MealSession, Variant } from './models.js';
import { amount, byId, fail, parse, scheduleTransaction, send, settings, text } from './common.js';

export const email = z.email().trim().toLowerCase();
export const password = z.string().min(8).max(72).refine(v => Buffer.byteLength(v) <= 72);
export const publicUser = ({ id, name, email, role, active }) => ({ id, name, email, role, active });
export function owner(req, _res, next) {
  if (req.user.role !== 'OWNER') fail(403, 'Owner access required.');
  next();
}

export function identityRoutes(config) {
  const router = Router();
  const cookie = { httpOnly: true, sameSite: 'lax', secure: config.NODE_ENV === 'production', path: '/' };
  const login = (res, user) => {
    const token = jwt.sign({ sub: user.id }, config.JWT_SECRET, { expiresIn: config.JWT_EXPIRES_IN, algorithm: 'HS256' });
    res.cookie('meallie_session', token, { ...cookie, expires: new Date(jwt.decode(token).exp * 1000) });
    send(res, publicUser(user));
  };
  router.use((req, _res, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('origin') !== config.CLIENT_ORIGIN) fail(403, 'Untrusted request origin.');
    next();
  });
  const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, handler: (_req, res) => res.status(429).json({ error: { code: 'RATE_LIMIT', message: 'Try again later.' } }) });
  router.post('/auth/login', limiter, async (req, res) => {
    const input = parse({ email, password }, req.body);
    const user = await User.findOne({ email: input.email, active: true }).select('+passwordHash');
    if (!user || !await bcrypt.compare(input.password, user.passwordHash)) fail(401, 'Invalid email or password.');
    login(res, user);
  });
  router.post('/auth/register', limiter, async (req, res) => {
    const input = parse({ name: text, email, password, inviteCode: text }, req.body);
    const business = await Business.findOne().select('+inviteCodeHash');
    if (!business?.inviteCodeHash || !await bcrypt.compare(input.inviteCode, business.inviteCodeHash)) fail(403, 'Invalid invitation.');
    const user = await User.create({ name: input.name, email: input.email, passwordHash: await bcrypt.hash(input.password, 12), role: 'CUSTOMER' });
    login(res, user);
  });
  router.post('/auth/logout', (req, res) => { parse({}, req.body ?? {}); res.clearCookie('meallie_session', cookie); send(res, null); });
  router.use(async (req, _res, next) => {
    let payload;
    try { payload = jwt.verify(req.cookies.meallie_session, config.JWT_SECRET, { algorithms: ['HS256'] }); }
    catch { fail(401, 'Please sign in.'); }
    req.user = await User.findOne({ _id: payload.sub, active: true });
    if (!req.user) fail(401, 'Please sign in.');
    next();
  });

  router.get('/auth/me', (req, res) => send(res, publicUser(req.user)));
  router.get('/business/settings', async (_req, res) => send(res, await settings()));
  router.patch('/business/settings', owner, async (req, res) => {
    const input = parse({
      businessName: text, timezone: text.refine(v => { try { new Intl.DateTimeFormat('en', { timeZone: v }); return true; } catch { return false; } }),
      operatingDays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
      billingCycle: z.enum(['WEEKLY','MONTHLY']), confirmationMode: z.enum(['AUTO','MANUAL']),
    }, req.body);
    send(res, await scheduleTransaction(session => Business.findOneAndUpdate({}, input, { returnDocument: 'after', session, runValidators: true })));
  });
  router.post('/business/invite/rotate', owner, async (req, res) => {
    parse({}, req.body ?? {});
    const inviteCode = randomBytes(18).toString('base64url');
    await Business.updateOne({}, { inviteCodeHash: await bcrypt.hash(inviteCode, 12), inviteCodeUpdatedAt: new Date() });
    send(res, { inviteCode });
  });
  router.get('/customers', owner, async (_req, res) => send(res, (await User.find({ role: 'CUSTOMER' }).sort('name')).map(publicUser)));
  router.patch('/customers/:id', owner, async (req, res) => {
    const { active } = parse({ active: z.boolean() }, req.body);
    const user = await byId(User, req.params.id, { role: 'CUSTOMER' });
    user.active = active; await user.save(); send(res, publicUser(user));
  });
  const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
  for (const [path, model, fields] of [
    ['meal-sessions', MealSession, { name: text, active: z.boolean(), startTime: time, defaultCutoffTime: time, endTime: time }],
    ['meal-variants', Variant, { name: text, active: z.boolean(), basePricePaise: amount }],
  ]) {
    const validate = (body) => {
      const input = parse(fields, body);
      if (input.startTime && !(input.startTime < input.defaultCutoffTime && input.defaultCutoffTime <= input.endTime)) fail(400, 'Require start < cutoff <= end.');
      return input;
    };
    router.get('/' + path, async (_req, res) => send(res, await model.find().sort('name')));
    router.post('/' + path, owner, async (req, res) => send(res, await model.create(validate(req.body)), 201));
    router.patch('/' + path + '/:id', owner, async (req, res) => {
      const input = validate(req.body);
      send(res, await scheduleTransaction(async session => {
        const doc = await byId(model, req.params.id, {}, session);
        Object.assign(doc, input);
        return doc.save({ session });
      }));
    });
  }
  return router;
}
