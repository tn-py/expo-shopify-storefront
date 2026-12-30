import type { QueryClient } from '@tanstack/react-query';

export const customerQueryRoot = ['customer'] as const;

export function customerQueryKey(
  sessionKey: string,
  resource: 'orders' | 'order' | 'addresses',
  detail?: string,
) {
  return detail
    ? [...customerQueryRoot, sessionKey, resource, detail] as const
    : [...customerQueryRoot, sessionKey, resource] as const;
}

export async function clearCustomerQueries(client: QueryClient): Promise<void> {
  await client.cancelQueries({ queryKey: customerQueryRoot });
  client.removeQueries({ queryKey: customerQueryRoot });
}

// The token endpoint's HTTP status is not exposed by expo-auth-session's
// refreshAsync (it only surfaces the JSON `error` field), so these RFC 6749
// §5.2 token-endpoint error codes plus `invalid_token` stand in for
// "HTTP 400/401 with an OAuth error body".
const TERMINAL_REFRESH_ERROR_CODES = new Set([
  'invalid_grant',
  'invalid_token',
  'invalid_request',
  'invalid_client',
  'unauthorized_client',
  'unsupported_grant_type',
  'invalid_scope',
]);

export function isTerminalRefreshError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' && TERMINAL_REFRESH_ERROR_CODES.has(code);
}
