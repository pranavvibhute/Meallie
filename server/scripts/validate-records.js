// Read-only compatibility audit. No index creation, saves, migrations or cleanup.
import mongoose from 'mongoose';
import { loadLocalEnv, readEnv } from '../src/config/env.js';
import * as models from '../src/modules/models.js';

loadLocalEnv();
const deadline = setTimeout(() => {
  console.error('Read-only record audit timed out; no records were changed. Check Atlas access and rerun check:data.');
  process.exit(1);
}, 30000);
try {
  await mongoose.connect(readEnv().MONGODB_URI, { autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 8000 });
  let invalidTotal = 0;
  for (const [name, model] of Object.entries(models)) {
    let checked = 0, invalid = 0;
    const paths = new Set();
    const query = model.find();
    if (name === 'User') query.select('+passwordHash');
    for await (const record of query.cursor()) {
      checked++;
      try { await record.validate(); }
      catch (error) {
        if (!(error instanceof mongoose.Error.ValidationError)) throw error;
        invalid++;
        for (const path of Object.keys(error.errors)) paths.add(path.replace(/\.\d+/g, '.*'));
      }
    }
    invalidTotal += invalid;
    console.log(JSON.stringify({ model: name, checked, invalid, paths: [...paths] }));
  }
  if (invalidTotal) process.exitCode = 1;
} catch (error) {
  const code = ['ETIMEOUT', 'ENOTFOUND', 'ECONNREFUSED'].includes(error.code) ? error.code : 'CONNECTION_OR_VALIDATION_ERROR';
  console.error('Read-only record audit could not complete (' + code + '). Check connection and permissions; no records were changed.');
  process.exitCode = 1;
} finally { await mongoose.disconnect(); clearTimeout(deadline); }
