import { act, fireEvent, render } from '@testing-library/react-native';

import SetupScreen from '@/app/setup';

let mockPrivacyPolicyUrl = '';
let mockTermsUrl = '';

jest.mock('expo-linking', () => ({
  openURL: jest.fn(() => Promise.resolve(true)),
}));
jest.mock('@/shopify/env', () => ({
  isDemoStore: true,
  isStorefrontConfigured: false,
  ShopifyEnv: {
    get privacyPolicyUrl() { return mockPrivacyPolicyUrl; },
    get termsUrl() { return mockTermsUrl; },
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const Linking = jest.requireMock('expo-linking') as { openURL: jest.Mock };

beforeEach(() => {
  jest.clearAllMocks();
  mockPrivacyPolicyUrl = '';
  mockTermsUrl = '';
});

it('shows an accessible privacy policy link on /setup when set and opens it', async () => {
  mockPrivacyPolicyUrl = 'https://example.com/privacy';
  const view = await render(<SetupScreen />);

  const link = view.getByRole('link', { name: 'Privacy policy' });
  await act(async () => {
    fireEvent.press(link);
  });

  expect(Linking.openURL).toHaveBeenCalledWith('https://example.com/privacy');
  expect(view.queryByRole('link', { name: 'Terms of use' })).toBeNull();
});

it('hides the privacy policy link on /setup when unset or invalid', async () => {
  mockPrivacyPolicyUrl = 'http://example.com/privacy';
  const view = await render(<SetupScreen />);

  expect(view.queryByRole('link', { name: 'Privacy policy' })).toBeNull();
  expect(view.queryByRole('link', { name: 'Terms of use' })).toBeNull();
});
