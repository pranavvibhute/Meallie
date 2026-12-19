import { once } from 'node:events';
import { createApp } from './app.js';
import { connectDatabase } from './config/database.js';
import { loadLocalEnv, readEnv } from './config/env.js';

let settings;
let connection;

try {
  loadLocalEnv();
  settings = readEnv();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

if (settings) {
  try {
    connection = await connectDatabase(settings.MONGODB_URI);
  } catch {
    console.error('MongoDB startup failed. Check the database URI, network access, transaction support and index permissions.');
    process.exitCode = 1;
  }
}

if (connection) {
  const server = createApp(settings).listen(settings.PORT, 'localhost');
  try {
    await once(server, 'listening');
    console.info(`Meallie API listening on http://localhost:${settings.PORT}`);
    const shutdown = () => {
      server.close(async () => {
        try {
          await connection.close();
        } catch {
          console.error('Could not close the MongoDB connection cleanly.');
          process.exitCode = 1;
        }
      });
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  } catch {
    console.error(`Could not start the API listener on port ${settings.PORT}.`);
    process.exitCode = 1;
    await connection.close();
  }
}
