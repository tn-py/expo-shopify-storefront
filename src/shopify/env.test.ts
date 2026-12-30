/**
 * `process.env.EXPO_PUBLIC_*` is read at module-eval time, so each case
 * re-imports the module under a fresh `process.env` via `jest.isolateModules`.
 */

const mockCreateStorefrontApiClient = jest.fn((..._args: unknown[]) => ({
  request: jest.fn(),
}));

jest.mock('@shopify/storefront-api-client', () => ({
  createStorefrontApiClient: (...args: unknown[]) => mockCreateStorefrontApiClient(...args),
}));

const ENV_KEYS = [
  'EXPO_PUBLIC_SHOPIFY_STORE_DOMAIN',
  'EXPO_PUBLIC_SHOPIFY_STOREFRONT_TOKEN',
  'EXPO_PUBLIC_DEMO_MODE',
] as const;

function loadModules(overrides: Partial<Record<(typeof ENV_KEYS)[number], string>>) {
  const previous: Record<string, string | undefined> = {};
  for (const key of ENV_KEYS) previous[key] = process.env[key];
  for (const key of ENV_KEYS) delete process.env[key];
  Object.assign(process.env, overrides);

  let env!: typeof import('./env');
  let client!: typeof import('./client');
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- re-import under fresh env
    env = require('./env');
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- real ./env + real client together
    client = require('./client');
  });

  for (const key of ENV_KEYS) {
    if (previous[key] === undefined) delete process.env[key];
    else process.env[key] = previous[key];
  }
  return { env, client };
}

describe('isDemoStore / isStorefrontUsable', () => {
  it.each([undefined, '', 'off', '  OFF  ', 'true', '1'])(
    'is off when nothing is configured and DEMO_MODE=%p',
    (demoMode) => {
      const { env } = loadModules(demoMode === undefined ? {} : { EXPO_PUBLIC_DEMO_MODE: demoMode });
      expect(env.isStorefrontConfigured).toBe(false);
      expect(env.isDemoStore).toBe(false);
      expect(env.isStorefrontUsable).toBe(false);
    },
  );

  it.each(['on', ' ON '])('is demo mode when nothing is configured and DEMO_MODE=%p', (demoMode) => {
    const { env } = loadModules({ EXPO_PUBLIC_DEMO_MODE: demoMode });
    expect(env.isDemoStore).toBe(true);
    expect(env.isStorefrontUsable).toBe(true);
  });

  it('is never demo mode once the storefront is configured, regardless of DEMO_MODE', () => {
    const { env } = loadModules({
      EXPO_PUBLIC_SHOPIFY_STORE_DOMAIN: 'a-real-store.myshopify.com',
      EXPO_PUBLIC_SHOPIFY_STOREFRONT_TOKEN: 'token-value',
      EXPO_PUBLIC_DEMO_MODE: 'on',
    });
    expect(env.isStorefrontConfigured).toBe(true);
    expect(env.isDemoStore).toBe(false);
    expect(env.isStorefrontUsable).toBe(true);
  });

  it.each([undefined, 'on'])(
    'treats a placeholder domain from .env.example as not configured (DEMO_MODE=%p)',
    (demoMode) => {
      const { env } = loadModules({
        EXPO_PUBLIC_SHOPIFY_STORE_DOMAIN: 'example-store.myshopify.com',
        EXPO_PUBLIC_SHOPIFY_STOREFRONT_TOKEN: 'token-value',
        ...(demoMode === undefined ? {} : { EXPO_PUBLIC_DEMO_MODE: demoMode }),
      });
      expect(env.isStorefrontConfigured).toBe(false);
      expect(env.isDemoStore).toBe(demoMode === 'on');
      expect(env.isStorefrontUsable).toBe(demoMode === 'on');
    },
  );

  it.each([undefined, 'on'])('a domain with no token is still not configured (DEMO_MODE=%p)', (demoMode) => {
    const { env } = loadModules({
      EXPO_PUBLIC_SHOPIFY_STORE_DOMAIN: 'a-real-store.myshopify.com',
      ...(demoMode === undefined ? {} : { EXPO_PUBLIC_DEMO_MODE: demoMode }),
    });
    expect(env.isStorefrontConfigured).toBe(false);
    expect(env.isDemoStore).toBe(demoMode === 'on');
    expect(env.isStorefrontUsable).toBe(demoMode === 'on');
  });
});

describe('storefront() with the real ./env', () => {
  const realFetch = globalThis.fetch;

  beforeEach(() => {
    mockCreateStorefrontApiClient.mockClear();
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it.each([undefined, 'off'])(
    'rejects without fetching or constructing a client when DEMO_MODE=%p',
    async (demoMode) => {
      const fetchMock = jest.fn();
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const { client } = loadModules(demoMode === undefined ? {} : { EXPO_PUBLIC_DEMO_MODE: demoMode });
      const error = await client.storefront('query Shop { shop { name } }').catch((e: unknown) => e);

      expect(error).toBeInstanceOf(client.StorefrontError);
      expect((error as Error).message).toBe('This app isn’t connected to a store yet.');
      expect(fetchMock).not.toHaveBeenCalled();
      expect(mockCreateStorefrontApiClient).not.toHaveBeenCalled();
    },
  );

  it('calls mock.shop once when DEMO_MODE=on', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: { shop: { name: 'Demo Store' } } }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const { client } = loadModules({ EXPO_PUBLIC_DEMO_MODE: 'on' });
    const data = await client.storefront<{ shop: { name: string } }>('query Shop { shop { name } }');

    expect(data).toEqual({ shop: { name: 'Demo Store' } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('https://mock.shop/api');
    expect(mockCreateStorefrontApiClient).not.toHaveBeenCalled();
  });
});
