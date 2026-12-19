import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { connectIsolatedDatabase } from '../database.js';

it('enforces a unique index and rolls back MongoDB writes', async () => {
  const connection = await connectIsolatedDatabase();
  try {
    const collection = await connection.db.createCollection(`foundation_${randomUUID()}`);
    try {
      await collection.createIndex({ key: 1 }, { unique: true });
      await collection.insertOne({ key: 'original' });
      await expect(collection.insertOne({ key: 'original' })).rejects.toMatchObject({ code: 11000 });

      const session = await connection.startSession();
      try {
        session.startTransaction();
        await collection.insertOne({ key: 'rolled-back' }, { session });
        await session.abortTransaction();
        expect(await collection.countDocuments({ key: 'rolled-back' })).toBe(0);
      } finally {
        await session.endSession();
      }
    } finally {
      await collection.drop();
    }
  } finally {
    await connection.close();
  }
}, 30_000);
