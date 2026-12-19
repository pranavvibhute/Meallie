import { ZodError } from 'zod';
import { AppError } from '../utils/app-error.js';

export function notFound(_request, _response, next) {
  next(new AppError(404, 'NOT_FOUND', 'The requested resource was not found.'));
}

// Express identifies error-handling middleware by its four arguments.
export function handleError(error, request, response, next) {
  if (response.headersSent) return next(error);

  if (error instanceof AppError) {
    return response.status(error.status).json({ error: { code: error.code, message: error.message } });
  }
  if (error instanceof ZodError) {
    return response.status(400).json({ error: { code: 'VALIDATION', message: error.issues.map(issue => issue.path.join('.') + ' ' + issue.message).join('; ') } });
  }
  if (error.code === 11000) {
    return response.status(409).json({ error: { code: 'CONFLICT', message: 'A matching record already exists.' } });
  }
  if (error.type === 'entity.parse.failed') {
    return response.status(400).json({ error: { code: 'INVALID_JSON', message: 'Send a valid JSON body.' } });
  }
  if (error.type === 'entity.too.large') {
    return response.status(413).json({ error: { code: 'BODY_TOO_LARGE', message: 'The request body exceeds 32 KB.' } });
  }
  if (error.status === 415) {
    return response.status(415).json({ error: { code: 'UNSUPPORTED_BODY', message: 'The request body encoding is unsupported.' } });
  }
  // Whitelist diagnostics. Driver messages, stacks, bodies, query strings, IDs,
  // cookies and headers may contain credentials or personal/payment details.
  console.error(JSON.stringify({ event: 'request_failed', requestId: request.requestId,
    method: request.method, route: request.route?.path ?? 'unmatched',
    category: error.name === 'MongoServerError' ? 'database' : 'unexpected' }));
  return response.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.', requestId: request.requestId } });
}
