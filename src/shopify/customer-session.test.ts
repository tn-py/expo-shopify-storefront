import { QueryClient } from '@tanstack/react-query';
import { refreshAsync } from 'expo-auth-session';

import {
  clearCustomerQueries,
  customerQueryKey,
  isTerminalRefreshError,
} from './customer-session';

describe('customer session query boundaries', () => {
  it('does not expose customer A order data under customer B query keys', () => {
    const client = new QueryClient();
    client.setQueryData(customerQueryKey('session-a', 'orders'), ['order-a']);

    expect(client.getQueryData(customerQueryKey('session-b', 'orders'))).toBeUndefined();
    client.clear();
  });

  it('removes every customer query at sign-out without clearing public catalog data', async () => {
    const client = new QueryClient();
    client.setQueryData(customerQueryKey('session-a', 'orders'), ['order-a']);
    client.setQueryData(customerQueryKey('session-a', 'addresses'), ['address-a']);
    client.setQueryData(['products'], ['public-product']);

    await clearCustomerQueries(client);

    expect(client.getQueriesData({ queryKey: ['customer'] })).toEqual([]);
    expect(client.getQueryData(['products'])).toEqual(['public-product']);
    client.clear();
  });
});

describe('isTerminalRefreshError', () => {
  const discovery = { tokenEndpoint: 'https://account.example.com/oauth/token' };
  const originalFetch = globalThis.fetch;
  const jsonReply = (body: unknown) => ({
    headers: { get: () => 'application/json' },
    json: async () => body,
    text: async () => JSON.stringify(body),
  });
  const htmlReply = () => ({
    headers: { get: () => 'text/html' },
    json: async () => { throw new SyntaxError('Unexpected token < in JSON at position 0'); },
    text: async () => '<html><body>502 Bad Gateway</body></html>',
  });

  afterEach(() => { globalThis.fetch = originalFetch; });

  async function refreshFailure(makeReply: () => unknown): Promise<unknown> {
    globalThis.fetch = jest.fn(async () => makeReply()) as unknown as typeof fetch;
    return refreshAsync({ clientId: 'client', refreshToken: 'refresh-token' }, discovery)
      .then(() => null, (error) => error);
  }

  it.each([
    ['400 {"error":"invalid_grant"}', () => jsonReply({ error: 'invalid_grant' }), true],
    ['401 {"error":"invalid_token"}', () => jsonReply({ error: 'invalid_token' }), true],
    ['401 {"error":"invalid_client"}', () => jsonReply({ error: 'invalid_client' }), true],
    ['503 {"error":"temporarily_unavailable"}', () => jsonReply({ error: 'temporarily_unavailable' }), false],
    ['500 {"error":"server_error"}', () => jsonReply({ error: 'server_error' }), false],
    ['502 HTML body', htmlReply, false],
    ['fetch rejects with a network error', () => { throw new TypeError('Network request failed'); }, false],
  ])('classifies a token endpoint reply %s', async (_label, makeReply, terminal) => {
    const error = await refreshFailure(makeReply);
    expect(error).not.toBeNull();
    expect(isTerminalRefreshError(error)).toBe(terminal);
  });

  it('resolves a 500 JSON body without an access token', async () => {
    globalThis.fetch = jest.fn(async () => jsonReply({ message: 'oops' })) as unknown as typeof fetch;
    const response = await refreshAsync({ clientId: 'client', refreshToken: 'refresh-token' }, discovery);
    expect(response.accessToken).toBeUndefined();
  });

  it('never treats bare errors, unknown codes or non-objects as terminal', () => {
    const nonTerminal = [null, undefined, new Error('invalid_grant'), { code: 'something_new' }];
    for (const value of nonTerminal) expect(isTerminalRefreshError(value)).toBe(false);
  });
});
