import mongoose from 'mongoose';

export async function prepareDatabase(connection) {
  const { setName, msg, logicalSessionTimeoutMinutes } = await connection.db.admin().command({ hello: 1 });
  if (!logicalSessionTimeoutMinutes || (!setName && msg !== 'isdbgrid')) {
    throw new Error('MongoDB must be a replica set or a sharded cluster that supports transactions.');
  }
  await Promise.all(Object.values(connection.models).map((model) => model.init()));
}

export async function connectDatabase(uri) {
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 8_000 });
    await prepareDatabase(mongoose.connection);
    return mongoose.connection;
  } catch (error) {
    await mongoose.disconnect();
    throw error;
  }
}
