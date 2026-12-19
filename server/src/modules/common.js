import { z } from 'zod';
import { AppError } from '../utils/app-error.js';
import { Business, User } from './models.js';
import mongoose from 'mongoose';

export const id = z.string().regex(/^[a-f0-9]{24}$/i);
export const date = z.iso.date();
export const amount = z.number().int().min(0).max(100000000);
export const text = z.string().trim().min(1).max(200);
export const fail = (status, message) => { throw new AppError(status, status === 409 ? 'CONFLICT' : status === 404 ? 'NOT_FOUND' : 'INVALID_REQUEST', message); };
export const parse = (shape, value) => z.strictObject(shape).parse(value);
export const send = (res, data, status = 200) => res.status(status).json({ data });
export const byId = async (model, value, filter = {}, session) => {
  const query = model.findOne({ _id: id.parse(value), ...filter });
  const doc = await (session ? query.session(session) : query);
  if (!doc) fail(404, 'Record not found.');
  return doc;
};
export const scope = (req) => req.user.role === 'CUSTOMER' ? { customerId: req.user.id } : {};
export const settings = async (session) => {
  const query = Business.findOne();
  const business = await (session ? query.session(session) : query);
  if (!business) fail(409, 'Business setup required.');
  return business;
};
export const today = (timezone, now = new Date()) => new Intl.DateTimeFormat('en-CA', {
  timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
}).format(now);
export const eligible = { status: 'FULFILLED', acknowledgement: { $in: ['ACCEPTED', 'NOT_REQUIRED'] } };
export async function transaction(customerId, work) {
  return mongoose.connection.transaction(async (session) => {
    const user = await User.findOneAndUpdate({ _id: customerId, role: 'CUSTOMER' }, { $inc: { ledgerVersion: 1 } }, { session });
    if (!user) fail(404, 'Customer not found.');
    return work(session);
  });
}

// A single business schedule coordinates publication, edits, closure and order
// acceptance. MongoDB retries write conflicts using a fresh transaction snapshot.
export async function scheduleTransaction(work) {
  return mongoose.connection.transaction(async session => {
    const business = await Business.findOneAndUpdate({}, { $inc: { scheduleVersion: 1 } }, { session, returnDocument: 'after' });
    if (!business) fail(409, 'Business setup required.');
    return work(session, business);
  });
}
