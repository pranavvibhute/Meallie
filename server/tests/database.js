import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import { prepareDatabase } from '../src/config/database.js';
import { loadLocalEnv } from '../src/config/env.js';

function databaseName(uri, key) {
  try {
    return new mongoose.mongo.MongoClient(uri).options.dbName;
  } catch {
    throw new Error(`Set ${key} to a valid MongoDB URI with an explicit database name.`);
  }
}

export function isolatedDatabaseUri(env) {
  const uri = env.TEST_MONGODB_URI;
  if (!uri) {
    throw new Error('Set TEST_MONGODB_URI to run integration tests. Use a disposable database ending in _test.');
  }
  const testName = databaseName(uri, 'TEST_MONGODB_URI');
  if (!/^[a-z][a-z0-9_-]*_test$/.test(testName ?? '')) {
    throw new Error('TEST_MONGODB_URI must use a disposable database name ending in _test.');
  }
  if (env.MONGODB_URI && testName === databaseName(env.MONGODB_URI, 'MONGODB_URI')) {
    throw new Error('Integration tests refuse to use the application database name.');
  }
  return uri;
}

export function uniqueTestDatabaseUri(env) {
  const uri = isolatedDatabaseUri(env);
  const parsed = new URL(uri);
  parsed.pathname = '/meallie_' + randomBytes(12).toString('hex') + '_test';
  return parsed.toString();
}

export async function connectIsolatedDatabase() {
  loadLocalEnv();
  const uri = uniqueTestDatabaseUri(process.env);
  const connection = mongoose.createConnection(uri, { serverSelectionTimeoutMS: 8_000 });
  try {
    await connection.asPromise();
    await prepareDatabase(connection);
    return connection;
  } catch {
    await connection.close();
    throw new Error('Could not prepare the isolated MongoDB test database. Check connectivity, topology and permissions.');
  }
}
