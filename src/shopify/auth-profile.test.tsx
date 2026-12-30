import AsyncStorage from '@react-native-async-storage/async-storage';
import * as AuthSession from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, waitFor } from '@testing-library/react-native';
import { useEffect } from 'react';

import { AuthProvider, useAuth, type AuthContextValue } from './auth';
import { customerQueryKey } from './customer-session';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));
jest.mock('expo-auth-session', () => ({
  makeRedirectUri: jest.fn(() => 'shopstore://callback'),
  ResponseType: { Code: 'code' },
  AuthRequest: jest.fn(),
  refreshAsync: jest.fn(),
  exchangeCodeAsync: jest.fn(),
}));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));
jest.mock('@/lib/analytics', () => ({
  identify: jest.fn(),
  resetAnalytics: jest.fn(),
  track: jest.fn(),
}));
jest.mock('@/lib/monitoring', () => ({ setMonitoringUser: jest.fn() }));
jest.mock('@/notifications/onesignal', () => ({
  identifyPushUser: jest.fn(),
  resetPushUser: jest.fn(),
}));
jest.mock('./env', () => ({
  ShopifyEnv: {
    customerAccountApiUrl: 'https://account.example.com',
    customerAccountGraphqlUrl: 'https://account.example.com/graphql',
    customerAccountClientId: 'client',
    customerAccountScheme: 'shopstore',
    appScheme: 'shopstore',
  },
  isCustomerAccountConfigured: true,
}));

const mockSecureStore = SecureStore as jest.Mocked<typeof SecureStore>;
const mockAsyncStorage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;
const mockAuthSession = AuthSession as jest.Mocked<typeof AuthSession>;
const mockRouter = jest.requireMock('expo-router').router as { replace: jest.Mock };
const mockIdentify = jest.requireMock('@/lib/analytics').identify as jest.Mock;
const mockSetMonitoringUser = jest.requireMock('@/lib/monitoring').setMonitoringUser as jest.Mock;
const mockFetch = jest.fn();
globalThis.fetch = mockFetch;
let latestAuth: AuthContextValue | null = null;
let queryClient: QueryClient;
let durableStorage: Map<string, string>;

function Probe() {
  const auth = useAuth();
  useEffect(() => {
    latestAuth = auth;
  }, [auth]);
  return null;
}

beforeEach(() => {
  jest.clearAllMocks();
  latestAuth = null;
  durableStorage = new Map();
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  mockAsyncStorage.getItem.mockImplementation(async (key) => durableStorage.get(key) ?? null);
  mockAsyncStorage.setItem.mockImplementation(async (key, value) => {
    durableStorage.set(key, value);
  });
  mockAsyncStorage.removeItem.mockImplementation(async (key) => {
    durableStorage.delete(key);
  });
  mockSecureStore.getItemAsync.mockResolvedValue(JSON.stringify({
    accessToken: 'token',
    refreshToken: null,
    idToken: null,
    expiresAt: Date.now() + 3_600_000,
  }));
});

afterEach(() => {
  queryClient.clear();
  jest.restoreAllMocks();
});

function renderAuth() {
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider><Probe /></AuthProvider>
    </QueryClientProvider>,
  );
}

it('refreshes an expired stored access token before cold-start profile loading', async () => {
  mockSecureStore.getItemAsync.mockResolvedValue(JSON.stringify({
    accessToken: 'expired-token',
    refreshToken: 'refresh-token',
    idToken: null,
    expiresAt: Date.now() - 1,
  }));
  mockAuthSession.refreshAsync.mockResolvedValue({
    accessToken: 'fresh-token',
    refreshToken: 'next-refresh-token',
    expiresIn: 3600,
  } as AuthSession.TokenResponse);
  mockFetch.mockResolvedValueOnce({
    json: async () => ({
      data: {
        customer: {
          id: 'gid://shopify/Customer/1',
          firstName: 'Morgan',
          lastName: null,
          emailAddress: { emailAddress: 'member@example.com' },
        },
      },
    }),
  });

  await renderAuth();

  await waitFor(() => expect(latestAuth?.customerProfileStatus).toBe('ready'));
  expect(mockAuthSession.refreshAsync).toHaveBeenCalledWith(
    expect.objectContaining({ refreshToken: 'refresh-token' }),
    expect.any(Object),
  );
  expect(mockFetch).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'fresh-token' }) }),
  );
});

it('clears an expired non-refreshable session without requesting a profile', async () => {
  mockSecureStore.getItemAsync.mockResolvedValue(JSON.stringify({
    accessToken: 'expired-token',
    refreshToken: null,
    idToken: null,
    expiresAt: Date.now() - 1,
  }));

  await renderAuth();

  await waitFor(() => expect(latestAuth?.ready).toBe(true));
  await waitFor(() => expect(latestAuth?.isAuthenticated).toBe(false));
  expect(mockFetch).not.toHaveBeenCalled();
  expect(mockSecureStore.deleteItemAsync).toHaveBeenCalled();
});

it('refreshes an expired access token before retrying the customer profile', async () => {
  const initialNow = Date.now();
  const now = jest.spyOn(Date, 'now').mockReturnValue(initialNow);
  mockSecureStore.getItemAsync.mockResolvedValue(JSON.stringify({
    accessToken: 'first-token',
    refreshToken: 'refresh-token',
    idToken: null,
    expiresAt: initialNow + 120_000,
  }));
  mockFetch.mockRejectedValueOnce(new Error('offline'));
  await renderAuth();
  await waitFor(() => expect(latestAuth?.customerProfileStatus).toBe('error'));

  now.mockReturnValue(initialNow + 180_000);
  mockAuthSession.refreshAsync.mockResolvedValue({
    accessToken: 'retry-token',
    refreshToken: 'refresh-token',
    expiresIn: 3600,
  } as AuthSession.TokenResponse);
  mockFetch.mockResolvedValueOnce({
    json: async () => ({
      data: {
        customer: {
          id: 'gid://shopify/Customer/1',
          firstName: 'Morgan',
          lastName: null,
          emailAddress: { emailAddress: 'member@example.com' },
        },
      },
    }),
  });

  await act(async () => {
    await latestAuth!.retryCustomerProfile();
  });

  expect(mockFetch).toHaveBeenLastCalledWith(
    expect.any(String),
    expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'retry-token' }) }),
  );
  now.mockRestore();
});

it('surfaces profile load failure and recovers through an explicit retry', async () => {
  mockFetch.mockRejectedValueOnce(new Error('offline'));
  await renderAuth();

  await waitFor(() => expect(latestAuth?.customerProfileStatus).toBe('error'));
  expect(latestAuth?.customerProfileError).toMatch(/couldn’t load/i);

  mockFetch.mockResolvedValueOnce({
    json: async () => ({
      data: {
        customer: {
          id: 'gid://shopify/Customer/1',
          firstName: 'Morgan',
          lastName: null,
          emailAddress: { emailAddress: 'member@example.com' },
        },
      },
    }),
  });
  await act(async () => {
    await latestAuth!.retryCustomerProfile();
  });

  await waitFor(() => expect(latestAuth?.customerProfileStatus).toBe('ready'));
  expect(latestAuth?.customer?.emailAddress).toBe('member@example.com');
});

it('identifies analytics by the Shopify customer GID only, with no email or person properties', async () => {
  mockFetch.mockResolvedValueOnce({
    json: async () => ({
      data: {
        customer: {
          id: 'gid://shopify/Customer/1',
          firstName: 'Morgan',
          lastName: null,
          emailAddress: { emailAddress: 'member@example.com' },
        },
      },
    }),
  });
  await renderAuth();

  await waitFor(() => expect(latestAuth?.customerProfileStatus).toBe('ready'));

  expect(mockIdentify).toHaveBeenCalledTimes(1);
  expect(mockIdentify.mock.calls[0]).toEqual(['gid://shopify/Customer/1']);
  expect(JSON.stringify(mockIdentify.mock.calls)).not.toContain('member@example.com');
  const hasEmailLikeKey = (value: unknown): boolean => {
    if (!value || typeof value !== 'object') return false;
    return Object.entries(value).some(
      ([key, nested]) => /e-?mail/i.test(key) || hasEmailLikeKey(nested),
    );
  };
  for (const call of mockIdentify.mock.calls as unknown[][]) {
    expect(call.some(hasEmailLikeKey)).toBe(false);
  }
  expect(mockSetMonitoringUser).toHaveBeenCalledWith('gid://shopify/Customer/1');
});

it('clears the monitoring user on sign-out', async () => {
  mockFetch.mockResolvedValueOnce({
    json: async () => ({
      data: {
        customer: {
          id: 'gid://shopify/Customer/1',
          firstName: 'Morgan',
          lastName: null,
          emailAddress: { emailAddress: 'member@example.com' },
        },
      },
    }),
  });
  await renderAuth();
  await waitFor(() => expect(latestAuth?.customerProfileStatus).toBe('ready'));

  await act(async () => {
    await latestAuth!.signOut();
  });

  expect(mockSetMonitoringUser).toHaveBeenLastCalledWith(null);
});

it('removes protected customer data and navigation when signing out', async () => {
  mockFetch.mockResolvedValueOnce({
    json: async () => ({
      data: {
        customer: {
          id: 'gid://shopify/Customer/1',
          firstName: 'Morgan',
          lastName: null,
          emailAddress: { emailAddress: 'member@example.com' },
        },
      },
    }),
  });
  await renderAuth();
  await waitFor(() => expect(latestAuth?.customerProfileStatus).toBe('ready'));

  expect(latestAuth?.customerSessionKey).toBe('gid://shopify/Customer/1');
  queryClient.setQueryData(
    customerQueryKey(latestAuth!.customerSessionKey!, 'orders'),
    ['private-order'],
  );

  await act(async () => {
    await latestAuth!.signOut();
  });

  expect(queryClient.getQueriesData({ queryKey: ['customer'] })).toEqual([]);
  expect(mockRouter.replace).toHaveBeenCalledWith('/account');
  // No id token was stored, so no best-effort remote logout call is made —
  // only the earlier profile-load fetch happened.
  expect(mockFetch).toHaveBeenCalledTimes(1);
});

it('makes a best-effort call to Shopify’s end-session endpoint on sign-out when an id token is stored', async () => {
  mockSecureStore.getItemAsync.mockResolvedValue(JSON.stringify({
    accessToken: 'token',
    refreshToken: null,
    idToken: 'id-token-abc',
    expiresAt: Date.now() + 3_600_000,
  }));
  mockFetch.mockResolvedValue({ json: async () => ({}) });
  await renderAuth();
  await waitFor(() => expect(latestAuth?.ready).toBe(true));

  await act(async () => {
    await latestAuth!.signOut();
  });

  await waitFor(() => expect(mockFetch).toHaveBeenCalledWith(
    'https://account.example.com/logout?id_token_hint=id-token-abc',
  ));
});

it('never lets a hanging or failed remote logout call block or fail local sign-out', async () => {
  mockSecureStore.getItemAsync.mockResolvedValue(JSON.stringify({
    accessToken: 'token',
    refreshToken: null,
    idToken: 'id-token-abc',
    expiresAt: Date.now() + 3_600_000,
  }));
  mockFetch.mockImplementation((url: string) => {
    if (url.includes('/logout')) return new Promise(() => undefined); // never resolves
    return Promise.resolve({ json: async () => ({}) });
  });
  await renderAuth();
  await waitFor(() => expect(latestAuth?.ready).toBe(true));

  await act(async () => {
    await latestAuth!.signOut();
  });

  expect(latestAuth?.isAuthenticated).toBe(false);
  expect(mockRouter.replace).toHaveBeenCalledWith('/account');
});

it('still removes protected data when secure token deletion fails', async () => {
  mockFetch.mockResolvedValueOnce({
    json: async () => ({
      data: {
        customer: {
          id: 'gid://shopify/Customer/1',
          firstName: 'Morgan',
          lastName: null,
          emailAddress: { emailAddress: 'member@example.com' },
        },
      },
    }),
  });
  await renderAuth();
  await waitFor(() => expect(latestAuth?.customerProfileStatus).toBe('ready'));
  queryClient.setQueryData(
    customerQueryKey(latestAuth!.customerSessionKey!, 'orders'),
    ['private-order'],
  );
  mockSecureStore.deleteItemAsync.mockRejectedValueOnce(new Error('storage unavailable'));

  await act(async () => {
    await expect(latestAuth!.signOut()).rejects.toThrow('storage unavailable');
  });

  expect(queryClient.getQueriesData({ queryKey: ['customer'] })).toEqual([]);
  expect(latestAuth?.isAuthenticated).toBe(false);
  expect(mockRouter.replace).toHaveBeenCalledWith('/account');
});

it('keeps credentials non-rehydratable across restart when secure deletion fails', async () => {
  mockFetch.mockResolvedValue({
    json: async () => ({
      data: {
        customer: {
          id: 'gid://shopify/Customer/1',
          firstName: 'Morgan',
          lastName: null,
          emailAddress: { emailAddress: 'member@example.com' },
        },
      },
    }),
  });
  const firstMount = await renderAuth();
  await waitFor(() => expect(latestAuth?.customerProfileStatus).toBe('ready'));
  mockSecureStore.deleteItemAsync.mockRejectedValue(new Error('storage unavailable'));

  await act(async () => {
    await expect(latestAuth!.signOut()).rejects.toThrow('storage unavailable');
  });
  await firstMount.unmount();
  latestAuth = null;
  const profileRequestsBeforeRestart = mockFetch.mock.calls.length;

  await renderAuth();

  await waitFor(() => expect(latestAuth?.ready).toBe(true));
  expect((latestAuth as AuthContextValue | null)?.isAuthenticated).toBe(false);
  expect(mockFetch).toHaveBeenCalledTimes(profileRequestsBeforeRestart);
});

describe('single-flight token refresh', () => {
  const profileResponse = {
    json: async () => ({
      data: {
        customer: {
          id: 'gid://shopify/Customer/1',
          firstName: 'Morgan',
          lastName: null,
          emailAddress: { emailAddress: 'member@example.com' },
        },
      },
    }),
  };

  function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  }

  beforeEach(() => {
    mockSecureStore.deleteItemAsync.mockResolvedValue(undefined);
    mockSecureStore.setItemAsync.mockResolvedValue(undefined);
  });

  it('shares one refresh between concurrent callers and keeps the session', async () => {
    const initialNow = Date.now();
    const now = jest.spyOn(Date, 'now').mockReturnValue(initialNow);
    mockSecureStore.getItemAsync.mockResolvedValue(JSON.stringify({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      idToken: null,
      expiresAt: initialNow + 120_000,
    }));
    mockFetch.mockResolvedValue(profileResponse);
    await renderAuth();
    await waitFor(() => expect(latestAuth?.customerProfileStatus).toBe('ready'));

    now.mockReturnValue(initialNow + 180_000);
    const refresh = deferred<AuthSession.TokenResponse>();
    mockAuthSession.refreshAsync.mockReturnValue(refresh.promise);

    let first!: Promise<string | null>;
    let second!: Promise<string | null>;
    await act(async () => {
      first = latestAuth!.getAccessToken();
      second = latestAuth!.getAccessToken();
    });
    expect(mockAuthSession.refreshAsync).toHaveBeenCalledTimes(1);

    await act(async () => {
      refresh.resolve({
        accessToken: 'access-2',
        refreshToken: 'refresh-2',
        expiresIn: 3600,
      } as AuthSession.TokenResponse);
      await expect(first).resolves.toBe('access-2');
      await expect(second).resolves.toBe('access-2');
    });

    expect(mockAuthSession.refreshAsync).toHaveBeenCalledTimes(1);
    expect(mockAuthSession.refreshAsync).toHaveBeenCalledWith(
      expect.objectContaining({ refreshToken: 'refresh-1' }),
      expect.any(Object),
    );
    expect(mockSecureStore.setItemAsync).toHaveBeenCalledTimes(1);
    expect(mockSecureStore.setItemAsync).toHaveBeenCalledWith(
      'storefront.customer.tokens',
      expect.any(String),
    );
    const saved = JSON.parse(mockSecureStore.setItemAsync.mock.calls[0][1] as string);
    expect(saved.refreshToken).toBe('refresh-2');
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(mockSecureStore.deleteItemAsync).not.toHaveBeenCalled();
    await waitFor(() => expect(latestAuth!.isAuthenticated).toBe(true));
    now.mockRestore();
  });

  it('signs out exactly once when a concurrent refresh fails', async () => {
    const initialNow = Date.now();
    const now = jest.spyOn(Date, 'now').mockReturnValue(initialNow);
    mockSecureStore.getItemAsync.mockResolvedValue(JSON.stringify({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      idToken: null,
      expiresAt: initialNow + 120_000,
    }));
    mockFetch.mockResolvedValue(profileResponse);
    await renderAuth();
    await waitFor(() => expect(latestAuth?.customerProfileStatus).toBe('ready'));

    now.mockReturnValue(initialNow + 180_000);
    const refresh = deferred<AuthSession.TokenResponse>();
    mockAuthSession.refreshAsync.mockReturnValue(refresh.promise);

    let first!: Promise<string | null>;
    let second!: Promise<string | null>;
    await act(async () => {
      first = latestAuth!.getAccessToken();
      second = latestAuth!.getAccessToken();
    });

    await act(async () => {
      refresh.reject(Object.assign(new Error('invalid_grant'), { code: 'invalid_grant' }));
      await expect(first).resolves.toBeNull();
      await expect(second).resolves.toBeNull();
    });

    expect(mockAuthSession.refreshAsync).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).toHaveBeenCalledWith('/account');
    expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(latestAuth!.isAuthenticated).toBe(false));
    now.mockRestore();
  });

  it('reuses a landed refresh and spends the rotated refresh token next time', async () => {
    const initialNow = Date.now();
    const now = jest.spyOn(Date, 'now').mockReturnValue(initialNow);
    mockSecureStore.getItemAsync.mockResolvedValue(JSON.stringify({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      idToken: null,
      expiresAt: initialNow + 120_000,
    }));
    mockFetch.mockResolvedValue(profileResponse);
    await renderAuth();
    await waitFor(() => expect(latestAuth?.customerProfileStatus).toBe('ready'));

    now.mockReturnValue(initialNow + 180_000);
    mockAuthSession.refreshAsync.mockResolvedValueOnce({
      accessToken: 'access-2',
      refreshToken: 'refresh-2',
      expiresIn: 3600,
    } as AuthSession.TokenResponse);

    let firstToken: string | null = null;
    await act(async () => {
      firstToken = await latestAuth!.getAccessToken();
    });
    expect(firstToken).toBe('access-2');
    expect(mockAuthSession.refreshAsync).toHaveBeenCalledTimes(1);

    let secondToken: string | null = null;
    await act(async () => {
      secondToken = await latestAuth!.getAccessToken();
    });
    expect(secondToken).toBe('access-2');
    expect(mockAuthSession.refreshAsync).toHaveBeenCalledTimes(1);

    now.mockReturnValue(initialNow + 180_000 + 3_600_000);
    mockAuthSession.refreshAsync.mockResolvedValueOnce({
      accessToken: 'access-3',
      refreshToken: 'refresh-3',
      expiresIn: 3600,
    } as AuthSession.TokenResponse);
    let thirdToken: string | null = null;
    await act(async () => {
      thirdToken = await latestAuth!.getAccessToken();
    });
    expect(thirdToken).toBe('access-3');
    expect(mockAuthSession.refreshAsync).toHaveBeenCalledTimes(2);
    expect(mockAuthSession.refreshAsync).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ refreshToken: 'refresh-2' }),
      expect.any(Object),
    );
    now.mockRestore();
  });

  it('discards a refresh that settles after sign-out', async () => {
    const initialNow = Date.now();
    const now = jest.spyOn(Date, 'now').mockReturnValue(initialNow);
    mockSecureStore.getItemAsync.mockResolvedValue(JSON.stringify({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      idToken: null,
      expiresAt: initialNow + 120_000,
    }));
    mockFetch.mockResolvedValue(profileResponse);
    await renderAuth();
    await waitFor(() => expect(latestAuth?.customerProfileStatus).toBe('ready'));

    now.mockReturnValue(initialNow + 180_000);
    const refresh = deferred<AuthSession.TokenResponse>();
    mockAuthSession.refreshAsync.mockReturnValue(refresh.promise);

    let pending!: Promise<string | null>;
    await act(async () => {
      pending = latestAuth!.getAccessToken();
    });
    await act(async () => {
      await latestAuth!.signOut();
    });
    await act(async () => {
      refresh.resolve({
        accessToken: 'access-2',
        refreshToken: 'refresh-2',
        expiresIn: 3600,
      } as AuthSession.TokenResponse);
      await expect(pending).resolves.toBeNull();
    });

    const wroteAccess2 = mockSecureStore.setItemAsync.mock.calls.some(([, value]) =>
      String(value).includes('access-2'),
    );
    expect(wroteAccess2).toBe(false);
    expect(latestAuth!.isAuthenticated).toBe(false);
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).toHaveBeenCalledWith('/account');
    now.mockRestore();
  });

  const PROFILE_ERROR = 'We couldn’t load your customer profile. Check your connection and try again.';
  const networkError = () => new TypeError('Network request failed');
  const refreshed = (accessToken: string, refreshToken: string) =>
    ({ accessToken, refreshToken, expiresIn: 3600 }) as AuthSession.TokenResponse;

  async function getToken(): Promise<string | null> {
    let token: string | null = null;
    await act(async () => { token = await latestAuth!.getAccessToken(); });
    return token;
  }

  async function renderWithValidSession() {
    const initialNow = Date.now();
    const now = jest.spyOn(Date, 'now').mockReturnValue(initialNow);
    mockSecureStore.getItemAsync.mockResolvedValue(JSON.stringify({
      accessToken: 'access-1', refreshToken: 'refresh-1', idToken: null, expiresAt: initialNow + 120_000,
    }));
    mockFetch.mockResolvedValue(profileResponse);
    await renderAuth();
    await waitFor(() => expect(latestAuth?.customerProfileStatus).toBe('ready'));
    return { expire: (offsetMs: number) => now.mockReturnValue(initialNow + offsetMs) };
  }

  function expectSessionKept() {
    expect(mockSecureStore.deleteItemAsync).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(latestAuth?.isAuthenticated).toBe(true);
  }

  async function failExpiredRefreshOffline() {
    const session = await renderWithValidSession();
    session.expire(180_000);
    mockAuthSession.refreshAsync.mockRejectedValueOnce(networkError());
    expect(await getToken()).toBeNull();
    expect(latestAuth?.customerProfileStatus).toBe('error');
    expect(latestAuth?.customerProfileError).toBe(PROFILE_ERROR);
  }

  it('keeps the existing access token when a refresh fails while that token is still valid', async () => {
    const session = await renderWithValidSession();
    session.expire(120_000 - 30_000);
    mockAuthSession.refreshAsync.mockRejectedValue(networkError());

    expect(await getToken()).toBe('access-1');
    expect(mockAuthSession.refreshAsync).toHaveBeenCalledTimes(1);
    expect(latestAuth?.customerProfileStatus).toBe('ready');
    expectSessionKept();
  });

  it('keeps tokens, customer, cache and route with a retryable error when an expired token cannot refresh offline', async () => {
    const session = await renderWithValidSession();
    queryClient.setQueryData(customerQueryKey('gid://shopify/Customer/1', 'orders'), ['private-order']);
    session.expire(180_000);
    mockAuthSession.refreshAsync.mockRejectedValue(networkError());

    expect(await getToken()).toBeNull();
    expect(latestAuth?.customerProfileStatus).toBe('error');
    expect(latestAuth?.customerProfileError).toBe(PROFILE_ERROR);
    expect(latestAuth?.customerSessionKey).toBe('gid://shopify/Customer/1');
    expect(queryClient.getQueryData(customerQueryKey('gid://shopify/Customer/1', 'orders')))
      .toEqual(['private-order']);
    expect(mockAuthSession.refreshAsync).toHaveBeenCalledTimes(1);
    expect(mockAuthSession.refreshAsync).toHaveBeenCalledWith(
      expect.objectContaining({ refreshToken: 'refresh-1' }), expect.any(Object));
    expectSessionKept();
  });

  it('retries once with the original refresh token and recovers the profile after an offline failure', async () => {
    await failExpiredRefreshOffline();

    mockAuthSession.refreshAsync.mockRejectedValueOnce(networkError());
    await act(async () => {
      await expect(latestAuth!.retryCustomerProfile()).rejects.toThrow(PROFILE_ERROR);
    });
    expect(mockAuthSession.refreshAsync).toHaveBeenCalledTimes(2);

    mockAuthSession.refreshAsync.mockResolvedValueOnce(refreshed('access-2', 'refresh-2'));
    mockFetch.mockResolvedValueOnce(profileResponse);
    await act(async () => { await latestAuth!.retryCustomerProfile(); });

    expect(mockAuthSession.refreshAsync).toHaveBeenCalledTimes(3);
    expect(mockAuthSession.refreshAsync).toHaveBeenNthCalledWith(
      3, expect.objectContaining({ refreshToken: 'refresh-1' }), expect.any(Object));
    await waitFor(() => expect(latestAuth?.customerProfileStatus).toBe('ready'));
    expect(mockFetch).toHaveBeenLastCalledWith(expect.any(String),
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'access-2' }) }));
  });

  it('recovers the profile when a later getAccessToken call refreshes successfully', async () => {
    await failExpiredRefreshOffline();

    mockAuthSession.refreshAsync.mockResolvedValueOnce(refreshed('access-2', 'refresh-2'));
    expect(await getToken()).toBe('access-2');

    await waitFor(() => expect(latestAuth?.customerProfileStatus).toBe('ready'));
    expect(mockFetch).toHaveBeenLastCalledWith(expect.any(String),
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'access-2' }) }));
  });

  it('surfaces the retryable profile error on a cold start when the stored token has expired offline', async () => {
    const initialNow = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(initialNow);
    mockSecureStore.getItemAsync.mockResolvedValue(JSON.stringify({
      accessToken: 'access-1', refreshToken: 'refresh-1', idToken: null, expiresAt: initialNow - 1,
    }));
    mockAuthSession.refreshAsync.mockRejectedValue(networkError());
    mockFetch.mockResolvedValue(profileResponse);

    await renderAuth();

    await waitFor(() => expect(latestAuth?.customerProfileStatus).toBe('error'));
    expect(latestAuth?.customerProfileError).toBe(PROFILE_ERROR);
    expect(mockAuthSession.refreshAsync).toHaveBeenCalledTimes(1);
    expect(mockFetch).not.toHaveBeenCalled();
    expectSessionKept();
  });

  it('treats a resolved response without an access token as transient and does not save it', async () => {
    const session = await renderWithValidSession();
    session.expire(180_000);
    mockAuthSession.refreshAsync.mockResolvedValueOnce({
      refreshToken: 'refresh-2',
    } as AuthSession.TokenResponse);

    expect(await getToken()).toBeNull();
    expect(latestAuth?.customerProfileStatus).toBe('error');
    expect(latestAuth?.customerProfileError).toBe(PROFILE_ERROR);
    expect(mockSecureStore.setItemAsync).not.toHaveBeenCalled();
    expectSessionKept();
  });

  it('keeps the refreshed tokens in memory when persisting them fails', async () => {
    const session = await renderWithValidSession();
    session.expire(180_000);
    mockAuthSession.refreshAsync.mockResolvedValueOnce(refreshed('access-2', 'refresh-2'));
    mockSecureStore.setItemAsync.mockRejectedValueOnce(new Error('storage unavailable'));

    expect(await getToken()).toBe('access-2');
    expect(mockSecureStore.setItemAsync).toHaveBeenCalledTimes(1);
    expectSessionKept();
  });

  it('does not sign out or restore the session when a refresh fails after sign-out', async () => {
    const session = await renderWithValidSession();
    session.expire(180_000);
    const refresh = deferred<AuthSession.TokenResponse>();
    mockAuthSession.refreshAsync.mockReturnValue(refresh.promise);

    let pending!: Promise<string | null>;
    await act(async () => { pending = latestAuth!.getAccessToken(); });
    await act(async () => { await latestAuth!.signOut(); });
    await act(async () => {
      refresh.reject(networkError());
      await expect(pending).resolves.toBeNull();
    });

    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).toHaveBeenCalledWith('/account');
    expect(latestAuth?.customerProfileStatus).toBe('idle');
    expect(latestAuth?.isAuthenticated).toBe(false);
  });

  it('clears the session when the token endpoint rejects with invalid_grant', async () => {
    const session = await renderWithValidSession();
    queryClient.setQueryData(customerQueryKey('gid://shopify/Customer/1', 'orders'), ['private-order']);
    session.expire(180_000);
    mockAuthSession.refreshAsync.mockRejectedValueOnce(
      Object.assign(new Error('invalid_grant'), { code: 'invalid_grant' }),
    );

    expect(await getToken()).toBeNull();
    expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueriesData({ queryKey: ['customer'] })).toEqual([]);
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).toHaveBeenCalledWith('/account');
    await waitFor(() => expect(latestAuth?.isAuthenticated).toBe(false));
  });
});
