import { act, fireEvent, render } from '@testing-library/react-native';
import { Alert } from 'react-native';

import AccountScreen from '@/app/(tabs)/account';
import AddressesScreen from '@/app/account/addresses';
import OrderDetailScreen from '@/app/account/order/[id]';
import OrdersScreen from '@/app/account/orders';
import { OrderCard } from '@/components/ui';
import { clearAccountDeletionNotice } from '@/lib/account-deletion-notice';

let mockOrderId = encodeURIComponent('gid://shopify/Order/123');
const mockSignOut = jest.fn();
const mockSignIn = jest.fn();
const mockOpenBrowser = jest.fn();
let mockAuthenticated = false;
let mockManagementUrl = 'https://accounts.example.com/addresses';
let mockPrivacyPolicyUrl = '';
let mockTermsUrl = '';
let mockAccountDeletionUrl = '';

jest.mock('expo-web-browser', () => ({
  WebBrowserResultType: { CANCEL: 'cancel', DISMISS: 'dismiss', OPENED: 'opened', LOCKED: 'locked' },
  openBrowserAsync: (...args: unknown[]) => mockOpenBrowser(...args),
}));
jest.mock('expo-linking', () => ({
  openURL: jest.fn(() => Promise.resolve(true)),
}));
jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ id: mockOrderId }),
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock('@/shopify/auth', () => ({
  useAuth: () => ({
    ready: true,
    isAuthenticated: mockAuthenticated,
    customer: mockAuthenticated ? {
      id: 'gid://shopify/Customer/1',
      firstName: 'Morgan',
      lastName: 'Lee',
      emailAddress: 'morgan@example.com',
    } : null,
    customerProfileStatus: mockAuthenticated ? 'ready' : 'idle',
    customerProfileError: null,
    customerSessionKey: mockAuthenticated ? 'gid://shopify/Customer/1' : null,
    getAccessToken: jest.fn(),
    signIn: mockSignIn,
    signOut: mockSignOut,
    retryCustomerProfile: jest.fn(),
  }),
}));
jest.mock('@/shopify/env', () => ({
  isCustomerAccountConfigured: true,
  ShopifyEnv: {
    get customerAccountManagementUrl() { return mockManagementUrl; },
    get privacyPolicyUrl() { return mockPrivacyPolicyUrl; },
    get accountDeletionUrl() { return mockAccountDeletionUrl; },
    get termsUrl() { return mockTermsUrl; },
    country: '',
    language: '',
    localize: 'device',
  },
}));
jest.mock('@/shopify/hooks', () => ({
  useShop: () => ({ data: { name: 'Studio' } }),
}));
jest.mock('@/notifications/onesignal', () => ({
  isPushConfigured: false,
  getPushPermission: jest.fn(),
  requestPushPermission: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/shopify/customer', () => ({
  useAddresses: jest.fn(),
  useOrders: jest.fn(),
  useOrder: jest.fn(),
}));
jest.mock('@/shopify/cart', () => ({ useCart: jest.fn() }));

const customer = jest.requireMock('@/shopify/customer') as {
  useAddresses: jest.Mock;
  useOrders: jest.Mock;
  useOrder: jest.Mock;
};
const cart = jest.requireMock('@/shopify/cart') as { useCart: jest.Mock };
const Linking = jest.requireMock('expo-linking') as { openURL: jest.Mock };

beforeEach(() => {
  jest.clearAllMocks();
  mockOrderId = encodeURIComponent('gid://shopify/Order/123');
  mockAuthenticated = false;
  mockManagementUrl = 'https://accounts.example.com/addresses';
  mockPrivacyPolicyUrl = '';
  mockTermsUrl = '';
  mockAccountDeletionUrl = '';
  mockSignOut.mockResolvedValue(undefined);
  mockSignIn.mockResolvedValue(undefined);
  mockOpenBrowser.mockReset();
  mockOpenBrowser.mockResolvedValue({ type: 'cancel' });
  clearAccountDeletionNotice();
  delete process.env.EXPO_PUBLIC_SUPPORT_EMAIL;
});

it('disables the protected-route sign-in action while OAuth is opening', async () => {
  let finishSignIn!: () => void;
  mockSignIn.mockReturnValue(new Promise<void>((resolve) => { finishSignIn = resolve; }));
  const view = await render(<OrdersScreen />);

  const firstPress = fireEvent.press(view.getByRole('button', { name: 'Sign in' }));
  const opening = await view.findByRole('button', { name: 'Opening sign in…' });
  expect(opening).toBeDisabled();
  const secondPress = fireEvent.press(opening);

  await act(async () => {
    finishSignIn();
    await Promise.all([firstPress, secondPress]);
  });
  expect(mockSignIn).toHaveBeenCalledTimes(1);
});

it('hides an insecure HTTP hosted address-management handoff', async () => {
  mockAuthenticated = true;
  mockManagementUrl = 'http://accounts.example.com/addresses';
  customer.useAddresses.mockReturnValue({
    data: {
      pages: [{
        customer: {
          defaultAddress: null,
          addresses: {
            edges: [],
            pageInfo: { hasNextPage: false, endCursor: null },
          },
        },
      }],
    },
    error: null,
    isPending: false,
    isError: false,
    isRefetching: false,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    hasNextPage: false,
    refetch: jest.fn(),
    fetchNextPage: jest.fn(),
  });

  const view = await render(<AddressesScreen />);

  expect(view.queryByRole('button', { name: 'Manage addresses online' })).toBeNull();
});

it('hides order support for an invalid header-injecting configured email', async () => {
  mockAuthenticated = true;
  process.env.EXPO_PUBLIC_SUPPORT_EMAIL = 'support@example.com\r\nBcc:attacker@example.com';
  customer.useOrder.mockReturnValue({
    data: {
      id: 'gid://shopify/Order/123',
      name: '#1001',
      processedAt: '2026-08-20T12:00:00Z',
      cancelledAt: null,
      financialStatus: 'PAID',
      fulfillmentStatus: 'FULFILLED',
      subtotal: { amount: '40.00', currencyCode: 'USD' },
      totalShipping: { amount: '2.00', currencyCode: 'USD' },
      totalTax: null,
      totalRefunded: { amount: '0.00', currencyCode: 'USD' },
      totalPrice: { amount: '42.00', currencyCode: 'USD' },
      shippingAddress: null,
      fulfillments: { nodes: [] },
      lineItems: { edges: [] },
    },
    error: null,
    isPending: false,
    isError: false,
    refetch: jest.fn(),
  });
  cart.useCart.mockReturnValue({ addLine: jest.fn() });

  const view = await render(<OrderDetailScreen />);

  expect(view.queryByRole('button', { name: 'Contact support about this order' })).toBeNull();
});

it.each([
  ['addresses', AddressesScreen],
  ['orders', OrdersScreen],
  ['order detail', OrderDetailScreen],
])('does not execute the %s customer hook while signed out', async (_name, Screen) => {
  const view = await render(<Screen />);

  expect(view.getByRole('button', { name: 'Sign in' })).toBeOnTheScreen();
  expect(customer.useAddresses).not.toHaveBeenCalled();
  expect(customer.useOrders).not.toHaveBeenCalled();
  expect(customer.useOrder).not.toHaveBeenCalled();
});

it.each([
  ['query string', encodeURIComponent('gid://shopify/Order/123?preview=true')],
  ['fragment', encodeURIComponent('gid://shopify/Order/123#shipment')],
  ['extra path suffix', encodeURIComponent('gid://shopify/Order/123/extra')],
  ['control character', encodeURIComponent('gid://shopify/Order/123\nBcc:attacker@example.com')],
  ['terminal whitespace', encodeURIComponent('gid://shopify/Order/123 ')],
  ['malformed URI encoding', '%E0%A4%A'],
])('does not execute the order hook for a direct link with %s', async (_case, routeId) => {
  mockAuthenticated = true;
  mockOrderId = routeId;
  customer.useOrder.mockReturnValue({
    data: null,
    error: null,
    isPending: false,
    isError: false,
    refetch: jest.fn(),
  });

  const view = await render(<OrderDetailScreen />);

  expect(view.getByText('This order link isn’t valid')).toBeOnTheScreen();
  expect(customer.useOrder).not.toHaveBeenCalled();
});

it('shows signed-in identity, accessible account destinations, and confirms sign-out', async () => {
  mockAuthenticated = true;
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
  const view = await render(<AccountScreen />);

  expect(view.getByText('Morgan Lee')).toBeOnTheScreen();
  expect(view.getByText('morgan@example.com')).toBeOnTheScreen();
  expect(view.getByRole('button', { name: 'Orders' })).toBeOnTheScreen();
  expect(view.getByRole('button', { name: 'Addresses' })).toBeOnTheScreen();

  await fireEvent.press(view.getByRole('button', { name: 'Sign out' }));
  expect(alert).toHaveBeenCalledWith(
    'Sign out?',
    expect.stringMatching(/customer data/i),
    expect.any(Array),
  );
  const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
  await act(async () => {
    buttons.find((button) => button.text === 'Sign out')?.onPress?.();
  });
  expect(mockSignOut).toHaveBeenCalledTimes(1);
  alert.mockRestore();
});

it('opens configured privacy policy and terms links from the account menu', async () => {
  mockPrivacyPolicyUrl = 'https://example.com/privacy';
  mockTermsUrl = 'https://example.com/terms';
  const view = await render(<AccountScreen />);

  const privacy = view.getByRole('button', { name: 'Privacy policy' });
  const terms = view.getByRole('button', { name: 'Terms of use' });

  await act(async () => {
    fireEvent.press(privacy);
  });
  await act(async () => {
    fireEvent.press(terms);
  });

  expect(Linking.openURL).toHaveBeenCalledWith('https://example.com/privacy');
  expect(Linking.openURL).toHaveBeenCalledWith('https://example.com/terms');
});

it.each([
  ['unset', '', ''],
  ['insecure http', 'http://example.com/privacy', 'http://example.com/terms'],
  ['malformed', 'not a url', 'not a url'],
])('hides privacy policy and terms rows when %s', async (_case, privacy, terms) => {
  mockPrivacyPolicyUrl = privacy;
  mockTermsUrl = terms;
  const view = await render(<AccountScreen />);

  expect(view.queryByRole('button', { name: 'Privacy policy' })).toBeNull();
  expect(view.queryByRole('button', { name: 'Terms of use' })).toBeNull();
});

it('exposes an accessible shared order card with separate status badges', async () => {
  const view = await render(
    <OrderCard
      order={{
        id: 'gid://shopify/Order/123',
        name: '#1001',
        processedAt: '2026-08-20T12:00:00Z',
        cancelledAt: null,
        financialStatus: 'PAID',
        fulfillmentStatus: 'PARTIALLY_FULFILLED',
        totalPrice: { amount: '42.00', currencyCode: 'USD' },
        lineItems: { edges: [] },
      }}
    />,
  );

  expect(view.getByRole('button', {
    name: 'Order #1001, $42.00, Aug 20, 2026, Paid, Partially fulfilled',
  })).toBeOnTheScreen();
  expect(view.getByLabelText('Paid')).toBeOnTheScreen();
  expect(view.getByLabelText('Partially fulfilled')).toBeOnTheScreen();
});

describe('Delete account', () => {
  const DELETION_URL = 'https://shop.merchant.test/pages/delete-account';
  const NOTICE_HEADING = 'Finish on the store’s website';
  const NOTICE_MESSAGE =
    'If you haven’t submitted your request, complete it on the store’s website. You’ve been signed out of this app on this device.';
  const CONFIRM_MESSAGE =
    'Continue to the store’s website to request deletion of your customer account and associated personal data. The store may retain records it is legally required to keep, such as order and tax records. You’ll be signed out of this app on this device.';

  const alertButtons = (alert: jest.SpyInstance, call = 0) =>
    alert.mock.calls[call][2] as { text: string; style?: string; onPress?: () => void }[];
  const pressContinue = async (alert: jest.SpyInstance) => {
    await act(async () => {
      alertButtons(alert).find((b) => b.text === 'Continue')?.onPress?.();
    });
  };
  const signInWithValidUrl = () => {
    mockAuthenticated = true;
    mockAccountDeletionUrl = DELETION_URL;
  };

  it('is never shown when signed out', async () => {
    const view = await render(<AccountScreen />);

    expect(view.queryByRole('button', { name: 'Delete account' })).toBeNull();
  });

  it.each([
    ['blank', '', 'Not set up for this store yet'],
    ['valid', DELETION_URL, 'Request deletion from the store'],
  ])('is shown when signed in with a %s URL', async (_case, url, detail) => {
    mockAuthenticated = true;
    mockAccountDeletionUrl = url;
    const view = await render(<AccountScreen />);

    expect(view.getByRole('button', { name: 'Delete account' })).toBeOnTheScreen();
    expect(view.getByText(detail)).toBeOnTheScreen();
  });

  it('confirms with the exact copy and buttons before opening the browser', async () => {
    signInWithValidUrl();
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const view = await render(<AccountScreen />);

    await fireEvent.press(view.getByRole('button', { name: 'Delete account' }));

    expect(alert).toHaveBeenCalledWith('Delete your account?', CONFIRM_MESSAGE, expect.any(Array));
    expect(alertButtons(alert).map((button) => [button.text, button.style])).toEqual([
      ['Cancel', 'cancel'],
      ['Continue', 'destructive'],
    ]);
    expect(mockOpenBrowser).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it.each([['ios', { type: 'cancel' }], ['android', { type: 'opened' }]])(
    'opens the URL on %s, disables the row while pending, and signs out after it resolves',
    async (_platform, browserResult) => {
      signInWithValidUrl();
      let resolveOpen!: (value: unknown) => void;
      mockOpenBrowser.mockReturnValue(new Promise((resolve) => { resolveOpen = resolve; }));
      let resolveSignOut!: () => void;
      mockSignOut.mockReturnValue(new Promise<void>((resolve) => { resolveSignOut = resolve; }));
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
      const view = await render(<AccountScreen />);

      await fireEvent.press(view.getByRole('button', { name: 'Delete account' }));
      await pressContinue(alert);

      expect(mockOpenBrowser).toHaveBeenCalledTimes(1);
      expect(mockOpenBrowser).toHaveBeenCalledWith(DELETION_URL);
      expect(view.getByRole('button', { name: 'Delete account' })).toBeDisabled();
      expect(mockSignOut).not.toHaveBeenCalled();

      await act(async () => { resolveOpen(browserResult); });
      expect(mockSignOut).toHaveBeenCalledTimes(1);

      await act(async () => { resolveSignOut(); });
      expect(view.getByRole('button', { name: 'Delete account' })).toBeEnabled();
      expect(alert).toHaveBeenCalledTimes(1);
      alert.mockRestore();
    },
  );

  it('shows the notice on a remounted signed-out screen and clears it after sign-in', async () => {
    signInWithValidUrl();
    mockOpenBrowser.mockResolvedValue({ type: 'dismiss' });
    let resolveSignOut!: () => void;
    mockSignOut.mockReturnValue(new Promise<void>((resolve) => { resolveSignOut = resolve; }));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const first = await render(<AccountScreen />);

    await fireEvent.press(first.getByRole('button', { name: 'Delete account' }));
    await pressContinue(alert);
    expect(mockSignOut).toHaveBeenCalledTimes(1);

    await first.unmount();
    mockAuthenticated = false;
    const second = await render(<AccountScreen />);
    expect(second.queryByText(NOTICE_HEADING)).toBeNull();

    await act(async () => { resolveSignOut(); });
    expect(await second.findByText(NOTICE_HEADING)).toBeOnTheScreen();
    expect(second.getByText(NOTICE_MESSAGE)).toBeOnTheScreen();

    mockAuthenticated = true;
    await act(async () => { second.rerender(<AccountScreen />); });
    mockAuthenticated = false;
    await act(async () => { second.rerender(<AccountScreen />); });
    expect(second.queryByText(NOTICE_HEADING)).toBeNull();
    alert.mockRestore();
  });

  it.each([
    ['blank', '', 'missing'],
    ['placeholder', 'https://example.com/delete', 'placeholder'],
  ])('shows the setup error for a %s URL without opening or signing out', async (_case, url, status) => {
    mockAuthenticated = true;
    mockAccountDeletionUrl = url;
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const warn = jest.spyOn(console, 'warn').mockImplementation(jest.fn());
    const view = await render(<AccountScreen />);

    await fireEvent.press(view.getByRole('button', { name: 'Delete account' }));

    expect(alert).toHaveBeenCalledWith(
      'Account deletion isn’t set up',
      'This store hasn’t configured its account deletion page yet.',
    );
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('EXPO_PUBLIC_ACCOUNT_DELETION_URL'),
      expect.stringContaining(status),
    );
    expect(mockOpenBrowser).not.toHaveBeenCalled();
    expect(mockSignOut).not.toHaveBeenCalled();
    alert.mockRestore();
    warn.mockRestore();
  });

  it.each([
    ['rejects', (mock: jest.Mock) => mock.mockRejectedValue(new Error('boom'))],
    ['resolves locked', (mock: jest.Mock) => mock.mockResolvedValue({ type: 'locked' })],
  ])('shows the open failure, skips sign-out and re-enables the row when openBrowserAsync %s', async (_case, setup) => {
    signInWithValidUrl();
    setup(mockOpenBrowser);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const view = await render(<AccountScreen />);

    await fireEvent.press(view.getByRole('button', { name: 'Delete account' }));
    await pressContinue(alert);

    expect(alert).toHaveBeenLastCalledWith(
      'Couldn’t open the deletion page',
      'Check your connection and try again.',
    );
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(view.getByRole('button', { name: 'Delete account' })).toBeEnabled();
    expect(view.queryByText(NOTICE_HEADING)).toBeNull();
    alert.mockRestore();
  });

  it('shows Couldn’t sign out without a notice and re-enables the row', async () => {
    signInWithValidUrl();
    mockSignOut.mockRejectedValue(new Error('keychain unavailable'));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const view = await render(<AccountScreen />);

    await fireEvent.press(view.getByRole('button', { name: 'Delete account' }));
    await pressContinue(alert);

    expect(alert).toHaveBeenLastCalledWith('Couldn’t sign out', 'keychain unavailable');
    expect(view.getByRole('button', { name: 'Delete account' })).toBeEnabled();
    expect(view.queryByText(NOTICE_HEADING)).toBeNull();
    alert.mockRestore();
  });
});
