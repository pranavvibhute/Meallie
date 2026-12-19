const baseUrl = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(response, error) {
    super(error?.message || (response.ok ? 'The API returned an invalid response.' : 'The request failed. Try again.'));
    this.status = response.status;
    this.code = error?.code;
    this.details = error?.details;
  }
}

export async function apiRequest(path, { body, headers, ...options } = {}) {
  const requestHeaders = new Headers(headers);
  requestHeaders.set('Accept', 'application/json');
  if (body !== undefined) requestHeaders.set('Content-Type', 'application/json');

  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: requestHeaders,
    credentials: 'same-origin',
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (response.status === 204) return null;
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload || !Object.hasOwn(payload, 'data')) {
    throw new ApiError(response, payload?.error);
  }
  return payload;
}
