import { z } from 'zod';
import { fail, id } from './common.js';

export const pageFields = { limit: z.coerce.number().int().min(1).max(200).optional(), cursor: z.string().max(1024).optional() };

// Descending stable tuple cursor; never accept an arbitrary client query/filter.
export function pageAfter(cursor, fields) {
  if (!cursor) return {};
  let values;
  try {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
    values = z.strictObject({ ...fields, _id: id }).parse(decoded);
  } catch { fail(400, 'Invalid history cursor.'); }
  const entries = Object.entries(values);
  return { $or: entries.map(([key, value], index) => ({
    ...Object.fromEntries(entries.slice(0, index)), [key]: { $lt: value },
  })) };
}

export function sendPage(res, rows, limit, fields) {
  const more = rows.length > limit;
  const data = rows.slice(0, limit);
  const last = data.at(-1);
  const nextCursor = more ? Buffer.from(JSON.stringify(Object.fromEntries([...fields, '_id'].map(key => [key, last[key]])))).toString('base64url') : null;
  res.json({ data, meta: { nextCursor } });
}
