import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'node:crypto';
import { identityRoutes } from './modules/identity.js';
import { orderRoutes } from './modules/orders.js';
import { financeRoutes } from './modules/finance.js';
import { handleError, notFound } from './middleware/errors.js';

export function createApp(config) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use((request, response, next) => {
    request.requestId = randomUUID();
    response.set('X-Request-Id', request.requestId);
    if (request.path.startsWith('/api/v1')) response.set('Cache-Control', 'private, no-store');
    next();
  });
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/v1/health', (_request, response) => {
    response.json({ data: { status: 'ok' } });
  });

  if (config) {
    app.use(cookieParser());
    app.use('/api/v1', identityRoutes(config), orderRoutes(), financeRoutes());
  }
  app.use(notFound);
  app.use(handleError);
  return app;
}
